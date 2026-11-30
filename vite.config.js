const { defineConfig } = require('vite');
const react = require('@vitejs/plugin-react');
const { handleLocalAgentRequest } = require('./server/localAgentHandler.cjs');
const { handleMultiProviderApi } = require('./server/multiProviderProxy.cjs');

function localAgentPlugin() {
  return {
    name: 'essential-local-agent',
    configureServer(server) {
      server.middlewares.use('/local-agent', async (req, res, next) => {
        const handled = await handleLocalAgentRequest(req, res);
        if (handled === false) next();
      });
      server.middlewares.use('/api', async (req, res) => {
        await handleMultiProviderApi(req, res);
      });
    }
  };
}

module.exports = defineConfig({
  plugins: [react(), localAgentPlugin()],
  define: {
    '__ENV_API_KEY__': JSON.stringify(process.env.APIKEY || '')
  },
  server: {
    host: true,
    hmr: true
  }
});
