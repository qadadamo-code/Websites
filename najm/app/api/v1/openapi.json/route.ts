// OpenAPI 3.1 description of Najm's public developer API (v1), for tools like Postman, Swagger UI or code generators.
export const dynamic = 'force-static';

const err = { $ref: '#/components/schemas/Error' };
const json = (schema: unknown) => ({ 'application/json': { schema } });
const errors = {
  401: { description: 'Missing or invalid key', content: json(err) },
  403: { description: 'The key cannot read this project', content: json(err) },
  404: { description: 'Not found', content: json(err) },
  429: { description: 'Too many requests', content: json(err) },
};

const spec = {
  openapi: '3.1.0',
  info: { title: 'Najm API', version: '1.0.0', description: 'Read your Najm projects and what their published sites receive (orders, bookings, messages). Create a key from Account > Developers. Every request carries "Authorization: Bearer najm_sk_...".' },
  servers: [{ url: 'https://najm.theplanetco.com/api/v1' }],
  security: [{ bearer: [] }],
  components: {
    securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'najm_sk_...' } },
    schemas: {
      Error: { type: 'object', properties: { error: { type: 'object', properties: { code: { type: 'string' }, message: { type: 'string' } }, required: ['code', 'message'] } } },
      Project: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, name: { type: 'string' }, kind: { type: 'string' }, slug: { type: ['string', 'null'] }, domain: { type: ['string', 'null'] }, published: { type: 'boolean' }, live_url: { type: ['string', 'null'], format: 'uri' }, updated_at: { type: 'string', format: 'date-time' } }, additionalProperties: true },
      Event: { type: 'object', properties: { id: { type: 'integer' }, type: { type: 'string', enum: ['order', 'booking', 'review', 'contact', 'whatsapp', 'visit'] }, status: { type: 'string' }, data: { type: 'object', additionalProperties: true }, created_at: { type: 'string', format: 'date-time' } }, additionalProperties: true },
    },
  },
  paths: {
    '/me': { get: { summary: 'The account that owns the key', operationId: 'getMe', responses: { 200: { description: 'Account', content: json({ type: 'object', properties: { data: { type: 'object', additionalProperties: true } } }) }, ...errors } } },
    '/projects': { get: { summary: 'List your projects', operationId: 'listProjects', responses: { 200: { description: 'Projects', content: json({ type: 'object', properties: { data: { type: 'array', items: { $ref: '#/components/schemas/Project' } } } }) }, ...errors } } },
    '/projects/{id}': { get: { summary: 'One project', operationId: 'getProject', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { 200: { description: 'Project', content: json({ type: 'object', properties: { data: { $ref: '#/components/schemas/Project' } } }) }, ...errors } } },
    '/projects/{id}/orders': { get: {
      summary: 'Orders and other events the published site received, newest first', operationId: 'listOrders',
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        { name: 'type', in: 'query', schema: { type: 'string', enum: ['order', 'booking', 'review', 'contact', 'whatsapp', 'visit', 'all'], default: 'order' } },
        { name: 'since', in: 'query', description: 'Only events newer than this ISO 8601 time', schema: { type: 'string', format: 'date-time' } },
        { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 200, default: 50 } },
      ],
      responses: { 200: { description: 'Events', content: json({ type: 'object', properties: { data: { type: 'array', items: { $ref: '#/components/schemas/Event' } }, count: { type: 'integer' } } }) }, 400: { description: 'Bad request', content: json(err) }, ...errors },
    } },
  },
};

export function GET() {
  return Response.json(spec, { headers: { 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=3600' } });
}
