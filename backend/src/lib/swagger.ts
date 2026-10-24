import swaggerJsdoc from 'swagger-jsdoc';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Green Godavari API',
      version: '1.0.0',
      description: `
API for Green Godavari Business Management System:
- Customer Ledger Accounts & Invoices
- Owner & Staff Portal Operations
- Owner Manual Attendance Desk & Payroll
- Inventory Management & Stock Tracking
- Real-time Messaging & Notifications

### Authentication
All protected endpoints require a Bearer JWT token in the \`Authorization\` header.
Owner endpoints additionally require \`X-Business-Id\` header.

### Rate Limiting
100 requests per minute per IP.
      `,
      contact: { name: 'Green Godavari Support', email: 'support@greengodavari.com' },
      license: { name: 'MIT' },
    },
    servers: [
      { url: 'http://localhost:4000/api/v1', description: 'Development' },
      { url: 'https://api.greengodavari.com/api/v1', description: 'Production' },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
      schemas: {
        Error: {
          type: 'object',
          properties: {
            error: { type: 'string' },
            details: { type: 'array', items: { type: 'object' } },
          },
        },
        PaginationMeta: {
          type: 'object',
          properties: {
            total: { type: 'integer' },
            page: { type: 'integer' },
            limit: { type: 'integer' },
            totalPages: { type: 'integer' },
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  },
  apis: ['./src/routes/*.ts', './src/routes/**/*.ts'],
};

export const swaggerSpec = swaggerJsdoc(options);
