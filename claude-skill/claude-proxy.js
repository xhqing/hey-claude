#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');

function loadEnv() {
  const envPath = path.resolve(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf-8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const value = trimmed.slice(eqIndex + 1).trim();
    if (!process.env[key] && value) process.env[key] = value;
  }
}

loadEnv();

const DEFAULT_MODEL = process.env.MODEL_NAME || 'Unknown';
const PORT = parseInt(process.env.PROXY_PORT || process.env.CLAUDE_PROXY_PORT, 10) || 8866;

// Default model mapping: Claude model names → target model
const DEFAULT_MODEL_MAP = {
  'claude-sonnet-4-20250514': DEFAULT_MODEL,
  'claude-sonnet-4': DEFAULT_MODEL,
  'claude-opus-4-1': DEFAULT_MODEL,
  'claude-opus-4-1-20250827': DEFAULT_MODEL,
  'claude-opus-4-7': DEFAULT_MODEL,
  'claude-opus-4-7-20251124': DEFAULT_MODEL,
  'claude-haiku-4-5': DEFAULT_MODEL,
  'claude-haiku-4-5-20251001': DEFAULT_MODEL,
};

// Validate configuration
if (!process.env.API_KEY) {
  console.error('[Claude Proxy] Error: API_KEY not set. Please configure .env file.');
  process.exit(1);
}

function resolveModelConfig(modelName) {
  const mappedModel = DEFAULT_MODEL_MAP[modelName] || modelName || DEFAULT_MODEL;
  return {
    apiKey: process.env.API_KEY,
    apiBase: process.env.API_BASE || 'https://api.xiaomimimo.com/v1',
    apiPath: '/chat/completions',
    targetModel: mappedModel
  };
}

function buildMessages(data) {
  const systemMsgs = data.messages?.filter(m => m.role === 'system') || [];
  const conversation = data.messages?.filter(m => m.role === 'user' || m.role === 'assistant') || [];
  return [
    ...systemMsgs.map(m => ({ role: 'system', content: m.content })),
    ...conversation.map(m => ({
      role: m.role,
      content: typeof m.content === 'string' ? m.content :
               Array.isArray(m.content) ? m.content.map(c => c.text || '').join('') : ''
    }))
  ];
}

function makeRequest(targetUrl, apiKey, requestBody) {
  return new Promise((resolve, reject) => {
    const url = new URL(targetUrl);
    const options = {
      hostname: url.hostname,
      port: url.port || 443,
      path: url.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
        'Content-Length': Buffer.byteLength(requestBody)
      }
    };

    const req = https.request(options, (res) => {
      const cleanup = () => {
        res.removeAllListeners();
        req.removeAllListeners();
      };

      let body = '';
      const onData = chunk => body += chunk;
      const onEnd = () => {
        cleanup();
        try {
          resolve(JSON.parse(body));
        } catch (e) {
          reject(new Error(`Failed to parse response: ${body}`));
        }
      };
      const onError = err => {
        cleanup();
        reject(err);
      };

      res.on('data', onData);
      res.once('end', onEnd);
      res.once('error', onError);
    });

    req.once('error', (err) => {
      req.removeAllListeners();
      reject(err);
    });

    req.write(requestBody);
    req.end();
  });
}

function makeStreamingRequest(targetUrl, apiKey, requestBody, clientRes) {
  const url = new URL(targetUrl);
  const options = {
    hostname: url.hostname,
    port: url.port || 443,
    path: url.pathname,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
      'Content-Length': Buffer.byteLength(requestBody)
    }
  };

  const targetReq = https.request(options, (targetRes) => {
    const cleanup = () => {
      targetRes.removeAllListeners();
      targetReq.removeAllListeners();
    };

    const handleError = (err) => {
      cleanup();
      if (!clientRes.headersSent) {
        clientRes.writeHead(502, {'Content-Type': 'application/json'});
        clientRes.end(JSON.stringify({type: 'error', error: {type: 'api_error', message: err.message}}));
      } else if (!clientRes.writableEnded) {
        clientRes.end();
      }
    };

    if (targetRes.statusCode !== 200) {
      let errBody = '';
      const onData = c => errBody += c;
      const onEnd = () => {
        cleanup();
        if (!clientRes.headersSent) {
          clientRes.writeHead(502, {'Content-Type': 'application/json'});
          clientRes.end(JSON.stringify({type: 'error', error: {type: 'api_error', message: `Target API error: ${errBody}`}}));
        }
      };
      targetRes.once('data', onData);
      targetRes.once('end', onEnd);
      targetRes.once('error', handleError);
      return;
    }

    clientRes.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'access-control-allow-origin': '*'
    });

    let buffer = '';
    const onData = chunk => {
      buffer += chunk.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;

        if (trimmed.startsWith('data: ')) {
          const dataStr = trimmed.slice(6);
          if (dataStr === '[DONE]') {
            cleanup();
            clientRes.write('data: [DONE]\n\n');
            clientRes.end();
            return;
          }
          try {
            const parsed = JSON.parse(dataStr);
            const choice = parsed.choices?.[0];
            const delta = choice?.delta;

            if (delta?.reasoning_content) {
              clientRes.write(`data: ${JSON.stringify({type: 'thinking_delta', thinking: delta.reasoning_content})}\n\n`);
            }

            if (delta?.content) {
              clientRes.write(`data: ${JSON.stringify({
                type: 'content_block_delta',
                index: 0,
                delta: {type: 'text_delta', text: delta.content}
              })}\n\n`);
            }

            if (delta?.tool_calls) {
              clientRes.write(`data: ${JSON.stringify({
                type: 'content_block_delta',
                index: 0,
                delta: {type: 'tool_use', tool_calls: delta.tool_calls}
              })}\n\n`);
            }
          } catch (e) {}
        }
      }
    };

    const onEnd = () => {
      cleanup();
      if (!clientRes.writableEnded) {
        clientRes.write('data: [DONE]\n\n');
        clientRes.end();
      }
    };

    targetRes.on('data', onData);
    targetRes.once('end', onEnd);
    targetRes.once('error', handleError);

    clientRes.once('close', cleanup);
  });

  targetReq.once('error', err => {
    targetReq.removeAllListeners();
    if (!clientRes.headersSent) {
      clientRes.writeHead(502, {'Content-Type': 'application/json'});
      clientRes.end(JSON.stringify({type: 'error', error: {type: 'api_error', message: err.message}}));
    } else if (!clientRes.writableEnded) {
      clientRes.end();
    }
  });

  targetReq.write(requestBody);
  targetReq.end();
}

async function handleNonStreaming(res, data, returnModel) {
  const modelConfig = resolveModelConfig(data.model);
  const { apiKey, apiBase, apiPath, targetModel } = modelConfig;

  const messages = buildMessages(data);
  const requestBody = JSON.stringify({
    model: targetModel,
    messages,
    max_tokens: data.max_tokens || 4096,
    temperature: data.temperature,
    stream: false
  });

  const targetUrl = `${apiBase}${apiPath}`;
  try {
    const result = await makeRequest(targetUrl, apiKey, requestBody);
    const content = result.choices?.[0]?.message?.content || '';
    const anthropicResult = {
      id: result.id || `msg_${Date.now()}`,
      type: 'message',
      role: 'assistant',
      model: returnModel || targetModel,
      content: [{ type: 'text', text: content }],
      stop_reason: result.choices?.[0]?.finish_reason || 'stop',
      stop_sequence: null,
      usage: result.usage || { input_tokens: 0, output_tokens: 0 }
    };
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'access-control-allow-origin': '*'
    });
    res.end(JSON.stringify(anthropicResult));
  } catch (err) {
    res.writeHead(502, {'Content-Type': 'application/json'});
    res.end(JSON.stringify({type: 'error', error: {type: 'api_error', message: err.message}}));
  }
}

async function handleStreaming(res, data) {
  const modelConfig = resolveModelConfig(data.model);
  const { apiKey, apiBase, apiPath, targetModel } = modelConfig;

  const messages = buildMessages(data);
  const requestBody = JSON.stringify({
    model: targetModel,
    messages,
    max_tokens: data.max_tokens || 4096,
    temperature: data.temperature,
    stream: true
  });

  const targetUrl = `${apiBase}${apiPath}`;
  makeStreamingRequest(targetUrl, apiKey, requestBody, res);
}

const server = http.createServer((req, res) => {

  if (req.method === 'OPTIONS') {
    res.writeHead(200, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-api-key, anthropic-version, anthropic-beta'
    });
    res.end();
    return;
  }

  if (req.url.startsWith('/v1/messages') && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', async () => {
      try {
        const data = JSON.parse(body);
        const requestedModel = data.model || DEFAULT_MODEL;
        const returnModel = requestedModel.startsWith('claude-') ? requestedModel : DEFAULT_MODEL;

        if (data.stream === true) {
          await handleStreaming(res, data);
        } else {
          await handleNonStreaming(res, data, returnModel);
        }
      } catch (err) {
        if (!res.headersSent) {
          res.writeHead(400, {'Content-Type': 'application/json'});
          res.end(JSON.stringify({error: err.message}));
        }
      }
    });
    return;
  }

  if (req.url === '/v1/models' || req.url === '/v1/models/' || req.url.startsWith('/v1/models?')) {
    const models = [
      { id: DEFAULT_MODEL, object: 'model', created: 1747000000, owned_by: 'proxy' },
    ];

    res.writeHead(200, {'Content-Type': 'application/json'});
    res.end(JSON.stringify({ object: 'list', data: models }));
    return;
  }

  if (!res.headersSent) {
    res.writeHead(404);
    res.end('Not Found');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[Claude Proxy] Running on http://127.0.0.1:${PORT}`);
  console.log(`[Claude Proxy] Default model: ${DEFAULT_MODEL}`);
  console.log(`[Claude Proxy] API base: ${process.env.API_BASE || 'https://api.xiaomimimo.com/v1'}`);
});
