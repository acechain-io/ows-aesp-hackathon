#!/usr/bin/env node
// ============================================================================
// AESP-OWS Gateway — stdio MCP Server Entry Point
// ============================================================================

import { AESPOWSServer } from './server.js';
import * as readline from 'node:readline';

async function main() {
  const server = new AESPOWSServer();
  await server.init();

  const config = server.getServerConfig();
  console.error(`[aesp-ows] Server started: ${config.name} v${config.version}`);
  console.error(`[aesp-ows] Agent ID: ${server.getAgentId()}`);
  console.error(`[aesp-ows] Mode: ${server.getBridge().isSimulated() ? 'simulated' : 'live'}`);
  console.error(`[aesp-ows] Tools: ${config.tools.map(t => t.name).join(', ')}`);

  const rl = readline.createInterface({ input: process.stdin });

  for await (const line of rl) {
    try {
      const message = JSON.parse(line);

      if (message.method === 'initialize') {
        const response = {
          jsonrpc: '2.0',
          id: message.id,
          result: {
            protocolVersion: '2024-11-05',
            serverInfo: { name: config.name, version: config.version },
            capabilities: { tools: {} },
          },
        };
        console.log(JSON.stringify(response));
      } else if (message.method === 'tools/list') {
        const response = {
          jsonrpc: '2.0',
          id: message.id,
          result: { tools: config.tools },
        };
        console.log(JSON.stringify(response));
      } else if (message.method === 'tools/call') {
        const result = await server.handleToolCall({
          name: message.params.name,
          arguments: message.params.arguments ?? {},
        });
        const response = {
          jsonrpc: '2.0',
          id: message.id,
          result,
        };
        console.log(JSON.stringify(response));
      } else if (message.method === 'notifications/initialized') {
        // No response needed
      } else {
        const response = {
          jsonrpc: '2.0',
          id: message.id,
          error: { code: -32601, message: `Method not found: ${message.method}` },
        };
        console.log(JSON.stringify(response));
      }
    } catch (err) {
      console.error(`[aesp-ows] Parse error: ${err}`);
    }
  }
}

main().catch(console.error);
