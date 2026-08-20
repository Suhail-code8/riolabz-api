'use strict';

const swaggerUi = require('swagger-ui-express');
const YAML = require('yamljs');
const path = require('path');

// Load OpenAPI specification
const openApiPath = path.join(__dirname, '../../docs/openapi.yaml');
const swaggerDocument = YAML.load(openApiPath);

// Dynamically set server URL if needed based on config, but v1 is hardcoded mostly.
// swaggerDocument.servers[0].url = `/api/${config.app.apiVersion}`;

const setupSwagger = (app) => {
  // Expose Swagger UI
  app.use(
    '/api/docs',
    swaggerUi.serve,
    swaggerUi.setup(swaggerDocument, {
      customSiteTitle: 'Riolabz E-commerce API Docs',
    })
  );

  // Expose raw JSON
  app.get('/api/docs.json', (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.send(swaggerDocument);
  });
};

module.exports = setupSwagger;
