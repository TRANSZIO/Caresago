import { env } from '../config/env';

export const swaggerDocument = {
  openapi: '3.0.0',
  info: {
    title: 'CareSago Vending Management Platform API',
    version: '1.0.0',
    description: `CareSago Enterprise Vending Machine & Franchise Operations Backend REST API.
    
### Authentication Instructions:
1. Call \`POST /api/v1/auth/login\` with your credentials to obtain a \`token\`.
2. Click the **Authorize** button at the top of this documentation.
3. In the **bearerAuth** box, enter your JWT token.
4. (Optional) Provide \`x-browser-id\` and \`x-tab-id\` headers if testing multi-session browser synchronization.`,
    contact: {
      name: 'CareSago Engineering Team',
      email: 'dev@caresago.com',
    },
  },
  servers: [
    ...(env.API_BASE_URL
      ? [
          {
            url: env.API_BASE_URL,
            description: 'Production Server (Configured Domain)',
          },
        ]
      : []),
    {
      url: `http://localhost:${env.PORT}`,
      description: 'Local Development Server',
    },
  ],
  tags: [
    { name: 'Auth', description: 'Authentication, session management, and password recovery' },
    { name: 'Users', description: 'User administration, hierarchical access, and status management' },
    { name: 'Roles', description: 'Role definitions and permission assignments' },
    { name: 'Permissions', description: 'Master permissions catalog and direct user overrides' },
    { name: 'Sessions', description: 'Active browser sessions tracking and revocation' },
    { name: 'Logs', description: 'Security audit logs and system event monitoring' },
    { name: 'History', description: 'Database entity mutation audit trail' },
    { name: 'Payment Config', description: 'Payment gateway configuration and merchant secrets' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Enter your Bearer token obtained from POST /api/v1/auth/login',
      },
      browserIdHeader: {
        type: 'apiKey',
        in: 'header',
        name: 'x-browser-id',
        description: 'Unique client browser UUID used for session binding',
      },
      tabIdHeader: {
        type: 'apiKey',
        in: 'header',
        name: 'x-tab-id',
        description: 'Unique browser tab ID for multi-tab synchronization',
      },
    },
    schemas: {
      ApiResponseSuccess: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string', example: 'Operation completed successfully' },
          data: { type: 'object' },
        },
      },
      ApiResponseError: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          code: {
            type: 'string',
            example: 'VALIDATION_ERROR',
            enum: [
              'AUTH_REQUIRED',
              'SESSION_INVALID',
              'SESSION_EXPIRED',
              'ACCOUNT_DISABLED',
              'FORBIDDEN',
              'PERMISSION_DENIED',
              'SCOPE_ACCESS_DENIED',
              'HIERARCHY_ACCESS_DENIED',
              'DELEGATION_DENIED',
              'VALIDATION_ERROR',
              'RESOURCE_NOT_FOUND',
              'CONFLICT',
              'RATE_LIMITED',
              'INTERNAL_ERROR',
            ],
          },
          message: { type: 'string', example: 'Detailed error message' },
          details: { type: 'object', nullable: true },
        },
      },
      PaginationMeta: {
        type: 'object',
        properties: {
          total: { type: 'integer', example: 42 },
          page: { type: 'integer', example: 1 },
          limit: { type: 'integer', example: 10 },
          totalPages: { type: 'integer', example: 5 },
          hasNext: { type: 'boolean', example: true },
          hasPrev: { type: 'boolean', example: false },
        },
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 },
          customer_id: { type: 'string', example: 'TZ2026090001' },
          username: { type: 'string', example: 'admin' },
          email: { type: 'string', format: 'email', example: 'admin@caresago.com' },
          phone: { type: 'string', example: '+91 9876543210', nullable: true },
          address: { type: 'string', example: 'Corporate Headquarters', nullable: true },
          status: { type: 'string', enum: ['ACTIVE', 'SUSPENDED', 'DISABLED', 'PENDING_APPROVAL'], example: 'ACTIVE' },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
          user_roles: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                role: { $ref: '#/components/schemas/Role' },
              },
            },
          },
        },
      },
      Role: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 },
          role_name: { type: 'string', example: 'Operator Admin' },
          role_code: { type: 'string', example: 'OPERATOR_ADMIN' },
          description: { type: 'string', example: 'Operational manager with kiosk control', nullable: true },
          status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'], example: 'ACTIVE' },
          created_at: { type: 'string', format: 'date-time' },
          role_permissions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                permission: { $ref: '#/components/schemas/Permission' },
              },
            },
          },
        },
      },
      Permission: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 },
          module: { type: 'string', example: 'USER' },
          resource: { type: 'string', example: 'user' },
          action: { type: 'string', example: 'view' },
          code: { type: 'string', example: 'user.view' },
          description: { type: 'string', example: 'View users list and profiles' },
        },
      },
      Session: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 12 },
          session_id: { type: 'string', format: 'uuid', example: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d' },
          user_id: { type: 'integer', example: 1 },
          browser_id: { type: 'string', example: 'chrome-desktop-xyz' },
          ip_address: { type: 'string', example: '127.0.0.1' },
          user_agent: { type: 'string', example: 'Mozilla/5.0...' },
          status: { type: 'string', enum: ['ACTIVE', 'REVOKED', 'EXPIRED'], example: 'ACTIVE' },
          login_at: { type: 'string', format: 'date-time' },
          last_activity_at: { type: 'string', format: 'date-time' },
          expires_at: { type: 'string', format: 'date-time' },
        },
      },
      AuditLog: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 101 },
          user_id: { type: 'integer', example: 1, nullable: true },
          event_type: { type: 'string', example: 'LOGIN_SUCCESS' },
          module: { type: 'string', example: 'AUTH' },
          description: { type: 'string', example: 'User logged in successfully' },
          ip_address: { type: 'string', example: '127.0.0.1', nullable: true },
          user_agent: { type: 'string', nullable: true },
          request_id: { type: 'string', nullable: true },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
      MutationHistory: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 25 },
          entity_type: { type: 'string', example: 'User' },
          entity_id: { type: 'string', example: '5' },
          action: { type: 'string', example: 'UPDATE' },
          before_state: { type: 'object', nullable: true },
          after_state: { type: 'object', nullable: true },
          changed_by: { type: 'integer', example: 1, nullable: true },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
      PaymentConfig: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 },
          user_id: { type: 'integer', example: 1 },
          provider: { type: 'string', enum: ['PhonePe', 'Razorpay', 'Cashfree', 'Paytm'], example: 'PhonePe' },
          merchant_id: { type: 'string', example: 'MERCHANT_001' },
          client_id: { type: 'string', example: 'cli_live_***', nullable: true },
          environment: { type: 'string', enum: ['SANDBOX', 'PRODUCTION'], example: 'SANDBOX' },
          status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'], example: 'ACTIVE' },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
        },
      },
      LoginRequest: {
        type: 'object',
        required: ['username', 'password'],
        properties: {
          username: { type: 'string', example: 'admin' },
          password: { type: 'string', format: 'password', example: 'Admin@12345' },
          browser_id: { type: 'string', example: 'b-9382-chrome-instance' },
          device_info: {
            type: 'object',
            properties: {
              browser: { type: 'string', example: 'Chrome' },
              os: { type: 'string', example: 'Windows' },
              device: { type: 'string', example: 'Desktop' },
            },
          },
        },
      },
      CreateUserRequest: {
        type: 'object',
        required: ['username', 'email', 'password'],
        properties: {
          customer_id: { type: 'string', example: 'TZ2026090001', description: 'Optional. Automatically generated 12-digit ID (TZ + YYYY + MM + 4 digits) if omitted.' },
          username: { type: 'string', example: 'johndoe' },
          email: { type: 'string', format: 'email', example: 'john@example.com' },
          password: { type: 'string', format: 'password', example: 'Secret@123' },
          phone: { type: 'string', example: '+91 9876500000' },
          address: { type: 'string', example: 'Sector 5, Salt Lake, Kolkata' },
          status: { type: 'string', enum: ['ACTIVE', 'SUSPENDED', 'DISABLED', 'PENDING_APPROVAL'], default: 'ACTIVE' },
          role_ids: { type: 'array', items: { type: 'integer' }, example: [2] },
          parent_id: { type: 'integer', example: 1 },
        },
      },
      UpdateUserRequest: {
        type: 'object',
        properties: {
          email: { type: 'string', format: 'email', example: 'john.updated@example.com' },
          password: { type: 'string', format: 'password', example: 'NewSecret@123' },
          phone: { type: 'string', example: '+91 9876511111' },
          address: { type: 'string', example: 'Updated Address' },
          status: { type: 'string', enum: ['ACTIVE', 'SUSPENDED', 'DISABLED', 'PENDING_APPROVAL'] },
          role_ids: { type: 'array', items: { type: 'integer' } },
        },
      },
      UpdateUserStatusRequest: {
        type: 'object',
        required: ['status'],
        properties: {
          status: { type: 'string', enum: ['ACTIVE', 'SUSPENDED', 'DISABLED', 'PENDING_APPROVAL'], example: 'SUSPENDED' },
        },
      },
      CreateRoleRequest: {
        type: 'object',
        required: ['role_name', 'role_code'],
        properties: {
          role_name: { type: 'string', example: 'Franchise Manager' },
          role_code: { type: 'string', example: 'FRANCHISE_MANAGER' },
          description: { type: 'string', example: 'Manager of regional vending units' },
          status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
          permission_ids: { type: 'array', items: { type: 'integer' }, example: [1, 2, 7] },
        },
      },
      UpdateRoleRequest: {
        type: 'object',
        properties: {
          role_name: { type: 'string', example: 'Senior Franchise Manager' },
          role_code: { type: 'string', example: 'SR_FRANCHISE_MANAGER' },
          description: { type: 'string' },
          status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] },
          permission_ids: { type: 'array', items: { type: 'integer' } },
        },
      },
      DirectPermissionAssignRequest: {
        type: 'object',
        required: ['user_id', 'permission_id'],
        properties: {
          user_id: { type: 'integer', example: 5 },
          permission_id: { type: 'integer', example: 10 },
          effect: { type: 'string', enum: ['ALLOW', 'DENY'], default: 'ALLOW' },
          start_at: { type: 'string', format: 'date-time' },
          end_at: { type: 'string', format: 'date-time' },
          status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
        },
      },
      CreatePaymentConfigRequest: {
        type: 'object',
        required: ['user_id', 'provider', 'merchant_id'],
        properties: {
          user_id: { type: 'integer', example: 1 },
          provider: { type: 'string', enum: ['PhonePe', 'Razorpay', 'Cashfree', 'Paytm'], example: 'PhonePe' },
          merchant_id: { type: 'string', example: 'PGTESTPAYUAT' },
          client_id: { type: 'string', example: 'phonepe_client_id_live' },
          client_secret: { type: 'string', example: 'secret_key_value' },
          api_key: { type: 'string', example: 'api_key_value' },
          api_secret: { type: 'string', example: 'api_secret_value' },
          salt_key: { type: 'string', example: '099eb0cd-02cf-4e2a-8aca-3e6c6aff0399' },
          salt_index: { type: 'string', example: '1' },
          environment: { type: 'string', enum: ['SANDBOX', 'PRODUCTION'], default: 'SANDBOX' },
          status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
        },
      },
      UpdatePaymentConfigRequest: {
        type: 'object',
        properties: {
          merchant_id: { type: 'string' },
          client_id: { type: 'string' },
          client_secret: { type: 'string' },
          api_key: { type: 'string' },
          api_secret: { type: 'string' },
          salt_key: { type: 'string' },
          salt_index: { type: 'string' },
          environment: { type: 'string', enum: ['SANDBOX', 'PRODUCTION'] },
          status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] },
        },
      },
    },
  },
  paths: {
    '/api/v1/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'User login',
        description: 'Authenticate with username/password. Returns JWT bearer token and initiates single active browser session tracking.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/LoginRequest' },
            },
          },
        },
        responses: {
          200: {
            description: 'Login successful',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string', example: 'Login successful' },
                    data: {
                      type: 'object',
                      properties: {
                        token: { type: 'string', example: 'eyJhbGciOiJIUzI1Ni...' },
                        sessionId: { type: 'string', format: 'uuid', example: 'b0d9e830-4e3a-4a25-b892-e4d0b1359c3d' },
                        user: { $ref: '#/components/schemas/User' },
                        roles: { type: 'array', items: { type: 'string' }, example: ['Super Admin'] },
                        permissions: { type: 'array', items: { type: 'string' }, example: ['user.view', 'user.create'] },
                      },
                    },
                  },
                },
              },
            },
          },
          401: {
            description: 'Invalid credentials or disabled account',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ApiResponseError' } },
            },
          },
        },
      },
    },
    '/api/v1/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'User logout',
        description: 'Revokes the active browser session in MySQL and Redis and disconnects WebSocket clients.',
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'Logged out successfully',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ApiResponseSuccess' } },
            },
          },
          401: {
            description: 'Unauthorized',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ApiResponseError' } },
            },
          },
        },
      },
    },
    '/api/v1/auth/session': {
      get: {
        tags: ['Auth'],
        summary: 'Get active session profile',
        description: 'Retrieves current user details, assigned roles, effective permissions, and session expiration.',
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'Session valid',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    data: {
                      type: 'object',
                      properties: {
                        user: { $ref: '#/components/schemas/User' },
                        session: {
                          type: 'object',
                          properties: {
                            sessionId: { type: 'string' },
                            browserId: { type: 'string' },
                            expiresAt: { type: 'string', format: 'date-time' },
                            loginAt: { type: 'string', format: 'date-time' },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          401: {
            description: 'Session invalid or expired',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ApiResponseError' } },
            },
          },
        },
      },
    },
    '/api/v1/auth/check-email': {
      post: {
        tags: ['Auth'],
        summary: 'Check if email is registered',
        description: 'Verifies whether an email address exists in the system without requiring authentication.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email'],
                properties: {
                  email: { type: 'string', format: 'email', example: 'admin@caresago.com' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Check status result',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    data: {
                      type: 'object',
                      properties: {
                        exists: { type: 'boolean', example: true },
                        username: { type: 'string', example: 'admin' },
                        message: { type: 'string', example: 'Registered account found' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/v1/auth/forgot-password/send-otp': {
      post: {
        tags: ['Auth'],
        summary: 'Send password reset OTP',
        description: 'Sends a 6-digit OTP to the specified email address.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email'],
                properties: {
                  email: { type: 'string', format: 'email', example: 'admin@caresago.com' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'OTP generated and sent',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ApiResponseSuccess' } },
            },
          },
        },
      },
    },
    '/api/v1/auth/forgot-password/reset': {
      post: {
        tags: ['Auth'],
        summary: 'Reset password with OTP',
        description: 'Validates the OTP and updates the user password.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'otp', 'newPassword'],
                properties: {
                  email: { type: 'string', format: 'email', example: 'admin@caresago.com' },
                  otp: { type: 'string', example: '123456' },
                  newPassword: { type: 'string', format: 'password', example: 'NewSecret@123' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Password reset successful',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ApiResponseSuccess' } },
            },
          },
          400: {
            description: 'Invalid OTP or validation error',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ApiResponseError' } },
            },
          },
        },
      },
    },
    '/api/v1/users': {
      get: {
        tags: ['Users'],
        summary: 'List users with pagination',
        description: 'Requires permission: `user.view`. Supports filtering by hierarchy boundary (users can only see themselves and subordinates unless super admin).',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
          { name: 'search', in: 'query', schema: { type: 'string' }, description: 'Search by username, email, or customer ID' },
        ],
        responses: {
          200: {
            description: 'List of users with pagination metadata',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    data: {
                      type: 'object',
                      properties: {
                        items: { type: 'array', items: { $ref: '#/components/schemas/User' } },
                        pagination: { $ref: '#/components/schemas/PaginationMeta' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      post: {
        tags: ['Users'],
        summary: 'Create a new user',
        description: 'Requires permission: `user.create`. Automatically provisions reporting relationships if parent_id is supplied.',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreateUserRequest' },
            },
          },
        },
        responses: {
          201: {
            description: 'User created successfully',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    data: { $ref: '#/components/schemas/User' },
                  },
                },
              },
            },
          },
          400: {
            description: 'Validation error or duplicate user',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ApiResponseError' } },
            },
          },
        },
      },
    },
    '/api/v1/users/{id}': {
      get: {
        tags: ['Users'],
        summary: 'Get user details by ID',
        description: 'Requires permission: `user.view`. Subject to hierarchical boundary checking.',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: {
            description: 'User profile details',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    data: { $ref: '#/components/schemas/User' },
                  },
                },
              },
            },
          },
          403: { description: 'Hierarchy access denied' },
          404: { description: 'User not found' },
        },
      },
      put: {
        tags: ['Users'],
        summary: 'Update user profile and roles',
        description: 'Requires permission: `user.update`. Updates details and role memberships.',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/UpdateUserRequest' },
            },
          },
        },
        responses: {
          200: {
            description: 'User updated successfully',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ApiResponseSuccess' } },
            },
          },
        },
      },
      delete: {
        tags: ['Users'],
        summary: 'Soft-delete user',
        description: 'Requires permission: `user.delete`. Cannot delete the super admin.',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: {
            description: 'User deleted successfully',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ApiResponseSuccess' } },
            },
          },
        },
      },
    },
    '/api/v1/users/{id}/status': {
      patch: {
        tags: ['Users'],
        summary: 'Update user status',
        description: 'Requires permission: `user.status`. When user is set to non-ACTIVE status, all active sessions are immediately revoked and WebSocket clients notified.',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/UpdateUserStatusRequest' },
            },
          },
        },
        responses: {
          200: {
            description: 'Status changed successfully',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ApiResponseSuccess' } },
            },
          },
        },
      },
    },
    '/api/v1/roles': {
      get: {
        tags: ['Roles'],
        summary: 'List system roles',
        description: 'Requires permission: `role.view`.',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
        ],
        responses: {
          200: {
            description: 'Paginated list of roles',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    data: {
                      type: 'object',
                      properties: {
                        items: { type: 'array', items: { $ref: '#/components/schemas/Role' } },
                        pagination: { $ref: '#/components/schemas/PaginationMeta' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      post: {
        tags: ['Roles'],
        summary: 'Create custom role',
        description: 'Requires permission: `role.create`. Can attach permission IDs.',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreateRoleRequest' },
            },
          },
        },
        responses: {
          201: {
            description: 'Role created successfully',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    data: { $ref: '#/components/schemas/Role' },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/v1/roles/{id}': {
      put: {
        tags: ['Roles'],
        summary: 'Update role and assigned permissions',
        description: 'Requires permission: `role.update`.',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/UpdateRoleRequest' },
            },
          },
        },
        responses: {
          200: {
            description: 'Role updated successfully',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ApiResponseSuccess' } },
            },
          },
        },
      },
      delete: {
        tags: ['Roles'],
        summary: 'Delete role',
        description: 'Requires permission: `role.delete`. Pre-defined core system roles cannot be deleted.',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: {
            description: 'Role deleted successfully',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ApiResponseSuccess' } },
            },
          },
        },
      },
    },
    '/api/v1/permissions': {
      get: {
        tags: ['Permissions'],
        summary: 'List master system permissions',
        description: 'Requires permission: `permission.view`. Returns all available system action codes.',
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'List of master permissions',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    data: { type: 'array', items: { $ref: '#/components/schemas/Permission' } },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/v1/permissions/assign': {
      post: {
        tags: ['Permissions'],
        summary: 'Assign direct user permission override',
        description: 'Requires permission: `permission.assign`. Directly grants (ALLOW) or explicitly denies (DENY) a permission to a specific user.',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/DirectPermissionAssignRequest' },
            },
          },
        },
        responses: {
          200: {
            description: 'Permission assigned successfully',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ApiResponseSuccess' } },
            },
          },
        },
      },
    },
    '/api/v1/permissions/{userId}/{permissionId}': {
      delete: {
        tags: ['Permissions'],
        summary: 'Revoke direct user permission override',
        description: 'Requires permission: `permission.assign`. Removes a direct permission record for a specific user.',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'userId', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'permissionId', in: 'path', required: true, schema: { type: 'integer' } },
        ],
        responses: {
          200: {
            description: 'Direct permission revoked successfully',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ApiResponseSuccess' } },
            },
          },
        },
      },
    },
    '/api/v1/sessions': {
      get: {
        tags: ['Sessions'],
        summary: 'List active sessions',
        description: 'Requires permission: `session.view`. Shows active browser sessions across the system.',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
          { name: 'userId', in: 'query', schema: { type: 'integer' }, description: 'Filter by specific user ID' },
        ],
        responses: {
          200: {
            description: 'Paginated active sessions',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    data: {
                      type: 'object',
                      properties: {
                        items: { type: 'array', items: { $ref: '#/components/schemas/Session' } },
                        pagination: { $ref: '#/components/schemas/PaginationMeta' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/v1/sessions/{sessionId}': {
      delete: {
        tags: ['Sessions'],
        summary: 'Revoke active session',
        description: 'Requires permission: `session.revoke`. Terminates the specified session immediately and broadcasts revocation event via WebSocket.',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'sessionId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: {
            description: 'Session revoked successfully',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ApiResponseSuccess' } },
            },
          },
        },
      },
    },
    '/api/v1/logs': {
      get: {
        tags: ['Logs'],
        summary: 'List security and audit logs',
        description: 'Requires permission: `log.view`. Filterable by user ID, event type, and module.',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
          { name: 'userId', in: 'query', schema: { type: 'integer' } },
          { name: 'eventType', in: 'query', schema: { type: 'string' } },
          { name: 'module', in: 'query', schema: { type: 'string' } },
        ],
        responses: {
          200: {
            description: 'Paginated audit logs',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    data: {
                      type: 'object',
                      properties: {
                        items: { type: 'array', items: { $ref: '#/components/schemas/AuditLog' } },
                        pagination: { $ref: '#/components/schemas/PaginationMeta' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/v1/history': {
      get: {
        tags: ['History'],
        summary: 'List entity mutation audit history',
        description: 'Requires permission: `history.view`. Tracks before and after state snapshots of database changes.',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
          { name: 'entityType', in: 'query', schema: { type: 'string', example: 'User' } },
          { name: 'entityId', in: 'query', schema: { type: 'string', example: '1' } },
        ],
        responses: {
          200: {
            description: 'Paginated entity mutation history',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    data: {
                      type: 'object',
                      properties: {
                        items: { type: 'array', items: { $ref: '#/components/schemas/MutationHistory' } },
                        pagination: { $ref: '#/components/schemas/PaginationMeta' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/v1/payment-config': {
      get: {
        tags: ['Payment Config'],
        summary: 'List payment gateway configurations',
        description: 'Requires permission: `payment.config.view`. Secrets are masked for security.',
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'List of payment gateway configs',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    data: { type: 'array', items: { $ref: '#/components/schemas/PaymentConfig' } },
                  },
                },
              },
            },
          },
        },
      },
      post: {
        tags: ['Payment Config'],
        summary: 'Create payment gateway configuration',
        description: 'Requires permission: `payment.config.create`. Sensitive keys are encrypted using AES-256-GCM before storage.',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreatePaymentConfigRequest' },
            },
          },
        },
        responses: {
          201: {
            description: 'Payment config created successfully',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    data: { $ref: '#/components/schemas/PaymentConfig' },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/v1/payment-config/{id}': {
      put: {
        tags: ['Payment Config'],
        summary: 'Update payment gateway configuration',
        description: 'Requires permission: `payment.config.update`.',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/UpdatePaymentConfigRequest' },
            },
          },
        },
        responses: {
          200: {
            description: 'Payment configuration updated',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ApiResponseSuccess' } },
            },
          },
        },
      },
      delete: {
        tags: ['Payment Config'],
        summary: 'Delete payment gateway configuration',
        description: 'Requires permission: `payment.config.delete`.',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: {
            description: 'Payment configuration deleted',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ApiResponseSuccess' } },
            },
          },
        },
      },
    },
    '/api/v1/payment-config/{id}/reveal': {
      post: {
        tags: ['Payment Config'],
        summary: 'Reveal decrypted payment gateway secrets',
        description: 'Requires elevated permission: `payment.config.secret.view`. Access is logged to the security audit trail.',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: {
            description: 'Decrypted credentials returned securely',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    data: {
                      type: 'object',
                      properties: {
                        client_secret: { type: 'string' },
                        api_key: { type: 'string' },
                        api_secret: { type: 'string' },
                        salt_key: { type: 'string' },
                      },
                    },
                  },
                },
              },
            },
          },
          403: { description: 'Permission denied' },
        },
      },
    },
  },
};
