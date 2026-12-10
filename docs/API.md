# API reference

The REST prefix is `/api/v1`. Use the generated [OpenAPI JSON](http://localhost:8090/v3/api-docs) and [Swagger UI](http://localhost:8090/swagger-ui/index.html) for current methods and schemas.

| Domain | Examples |
| --- | --- |
| Identity | `/auth/register`, `/auth/verify`, `/auth/login`, `/auth/refresh`, `/auth/forgot`, `/auth/reset` |
| Campus and search | `/public/{institution}/clubs`, `/events` and `/search` under the same institution prefix |
| Student | `/me/profile`, `/me/registrations`, `/me/participation`, `/me/certificates` |
| Management | `/management/events`, `/management/memberships`, `/admin/accounts`, `/admin/audit` |
| Live notifications | `/me/notifications`, short-lived ticket, and WebSocket invalidation followed by an authenticated REST fetch |
| Discovery | `/me/recommendations`, `/assistant` |

Authenticated operations use a bearer JWT. Cookie-based login, refresh and logout require `X-Club-Connect: 1`. Validation and workflow failures use Problem Details where applicable. Auth failures can be rejected before controller execution.
