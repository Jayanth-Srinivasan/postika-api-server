const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({
    origin: [
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        'https://postika-api-task.vercel.app'
    ],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Rate limiting 
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, 
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        error: 'Too Many Requests',
        message: 'Rate limit exceeded. Try again later.',
        retryAfter: '15 minutes'
    }
});

let users = [
    { id: 1, name: 'Nandhana', email: 'nandhuu2713@gmail.com', city: 'Chennai' },
    { id: 2, name: 'Niranjanee', email: 'niranjanee@gmail.com', city: 'Hyderabad' },
    { id: 3, name: 'Jayanth', email: 'jayanth@gmail.com', city: 'Bangalore' }
];

let nextId = 4;
let serverMaintenance = false;

// Health check endpoint
app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'OK',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        message: 'Server is running'
    });
});

const authenticateToken = (req, res, next) => {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({
            error: 'Unauthorized',
            message: 'Access token is required',
            code: 'NO_TOKEN'
        });
    }

    if (token === 'invalid-token') {
        return res.status(401).json({
            error: 'Unauthorized',
            message: 'Invalid or expired token',
            code: 'INVALID_TOKEN'
        });
    }

    if (token === 'expired-token') {
        return res.status(401).json({
            error: 'Unauthorized',
            message: 'Token has expired',
            code: 'EXPIRED_TOKEN'
        });
    }

    next();
};

// Server maintenance check
const checkMaintenance = (req, res, next) => {
    if (serverMaintenance) {
        return res.status(503).json({
            error: 'Service Unavailable',
            message: 'Server is under maintenance. Please try again later.',
            estimatedDowntime: '30 minutes'
        });
    }
    next();
};

// Input validation middleware
const validateUserInput = (req, res, next) => {
    const { name, email } = req.body;
    const errors = {};

    if (name !== undefined && (!name || name.trim().length < 2)) {
        errors.name = 'Name must be at least 2 characters long';
    }

    if (email !== undefined) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!email || !emailRegex.test(email)) {
            errors.email = 'Please provide a valid email address';
        }
    }

    if (Object.keys(errors).length > 0) {
        return res.status(400).json({
            error: 'Bad Request',
            message: 'Validation failed',
            code: 'VALIDATION_ERROR',
            errors: errors
        });
    }

    next();
};


// 200 OK - Get all users
app.get('/api/users', checkMaintenance, (req, res) => {
    try {
        res.status(200).json({
            success: true,
            message: 'Users retrieved successfully',
            data: users,
            count: users.length,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        res.status(500).json({
            error: 'Internal Server Error',
            message: 'Failed to retrieve users',
            code: 'FETCH_ERROR'
        });
    }
});

// 200 OK 
app.get('/api/users/:userId', checkMaintenance, (req, res) => {
    try {
        const id = parseInt(req.params.userId);

        if (isNaN(id)) {
            return res.status(400).json({
                error: 'Bad Request',
                message: 'User ID must be a valid number',
                code: 'INVALID_ID'
            });
        }

        const user = users.find(u => u.id === id);

        if (!user) {
            return res.status(404).json({
                error: 'Not Found',
                message: `User with ID ${id} not found`,
                code: 'USER_NOT_FOUND'
            });
        }

        res.status(200).json({
            success: true,
            message: 'User retrieved successfully',
            data: user
        });
    } catch (error) {
        res.status(500).json({
            error: 'Internal Server Error',
            message: 'Failed to retrieve user',
            code: 'FETCH_ERROR'
        });
    }
});

// 201 Created - Create new user
app.post('/api/users', checkMaintenance, validateUserInput, (req, res) => {
    try {
        const { name, email, city } = req.body;

        if (!name || !email) {
            return res.status(400).json({
                error: 'Bad Request',
                message: 'Name and email are required fields',
                code: 'MISSING_REQUIRED_FIELDS',
                details: {
                    name: !name ? 'Name is required' : null,
                    email: !email ? 'Email is required' : null
                }
            });
        }

        const existingUser = users.find(u => u.email.toLowerCase() === email.toLowerCase());
        if (existingUser) {
            return res.status(409).json({
                error: 'Conflict',
                message: 'User with this email already exists',
                code: 'DUPLICATE_EMAIL',
                existingUser: { id: existingUser.id, email: existingUser.email }
            });
        }

        const newUser = {
            id: nextId++,
            name: name.trim(),
            email: email.toLowerCase().trim(),
            city: city ? city.trim() : 'Not specified',
            createdAt: new Date().toISOString()
        };

        users.push(newUser);

        res.status(201).json({
            success: true,
            message: 'User created successfully',
            data: newUser,
            location: `/api/users/${newUser.id}`
        });
    } catch (error) {
        res.status(500).json({
            error: 'Internal Server Error',
            message: 'Failed to create user',
            code: 'CREATE_ERROR'
        });
    }
});

// 200 OK - Update user
app.put('/api/users/:userId', checkMaintenance, validateUserInput, (req, res) => {
    try {
        const id = parseInt(req.params.userId);
        const { name, email, city } = req.body;

        if (isNaN(id)) {
            return res.status(400).json({
                error: 'Bad Request',
                message: 'User ID must be a valid number',
                code: 'INVALID_ID'
            });
        }

        const userIndex = users.findIndex(u => u.id === id);

        if (userIndex === -1) {
            return res.status(404).json({
                error: 'Not Found',
                message: `User with ID ${id} not found`,
                code: 'USER_NOT_FOUND'
            });
        }

        if (!name || !email) {
            return res.status(400).json({
                error: 'Bad Request',
                message: 'Name and email are required for update',
                code: 'MISSING_REQUIRED_FIELDS'
            });
        }

        const duplicateUser = users.find(u => u.email.toLowerCase() === email.toLowerCase() && u.id !== id);
        if (duplicateUser) {
            return res.status(409).json({
                error: 'Conflict',
                message: 'Another user with this email already exists',
                code: 'DUPLICATE_EMAIL'
            });
        }

        const updatedUser = {
            ...users[userIndex],
            name: name.trim(),
            email: email.toLowerCase().trim(),
            city: city ? city.trim() : users[userIndex].city,
            updatedAt: new Date().toISOString()
        };

        users[userIndex] = updatedUser;

        res.status(200).json({
            success: true,
            message: 'User updated successfully',
            data: updatedUser
        });
    } catch (error) {
        res.status(500).json({
            error: 'Internal Server Error',
            message: 'Failed to update user',
            code: 'UPDATE_ERROR'
        });
    }
});

// 204 No Content 
app.delete('/api/users/:userId', checkMaintenance, authenticateToken, (req, res) => {
    try {
        const id = parseInt(req.params.userId);

        if (isNaN(id)) {
            return res.status(400).json({
                error: 'Bad Request',
                message: 'User ID must be a valid number',
                code: 'INVALID_ID'
            });
        }

        const userIndex = users.findIndex(u => u.id === id);

        if (userIndex === -1) {
            return res.status(404).json({
                error: 'Not Found',
                message: `User with ID ${id} not found`,
                code: 'USER_NOT_FOUND'
            });
        }

        if (users[userIndex].email === 'admin@email.com') {
            return res.status(403).json({
                error: 'Forbidden',
                message: 'Cannot delete admin user',
                code: 'ADMIN_DELETE_FORBIDDEN'
            });
        }

        users.splice(userIndex, 1);

        res.status(204).send();
    } catch (error) {
        res.status(500).json({
            error: 'Internal Server Error',
            message: 'Failed to delete user',
            code: 'DELETE_ERROR'
        });
    }
});

// 429 Too Many Requests -
app.get('/api/limited-resource', limiter, (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Access granted to limited resource',
        timestamp: new Date().toISOString(),
        remainingRequests: req.rateLimit ? req.rateLimit.remaining : 'N/A'
    });
});

// 422 Unprocessable Entity 
app.post('/api/users/validate', checkMaintenance, (req, res) => {
    try {
        const { email, age, phone } = req.body;
        const errors = {};

        if (email) {
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(email)) {
                errors.email = 'Invalid email format';
            }
        }

        if (age !== undefined) {
            if (isNaN(age) || age < 0 || age > 150) {
                errors.age = 'Age must be a number between 0 and 150';
            }
        }

        if (phone) {
            const phoneRegex = /^[6-9]\d{9}$/;
            if (!phoneRegex.test(phone)) {
                errors.phone = 'Phone must be a valid 10-digit Indian mobile number';
            }
        }

        if (Object.keys(errors).length > 0) {
            return res.status(422).json({
                error: 'Unprocessable Entity',
                message: 'Validation failed',
                code: 'VALIDATION_FAILED',
                errors: errors
            });
        }

        res.status(200).json({
            success: true,
            message: 'Validation passed',
            data: req.body
        });
    } catch (error) {
        res.status(500).json({
            error: 'Internal Server Error',
            message: 'Validation check failed',
            code: 'VALIDATION_ERROR'
        });
    }
});

// 500 Internal Server Error 
app.get('/api/server-error', (req, res) => {
    res.status(500).json({
        error: 'Internal Server Error',
        message: 'An unexpected error occurred on the server',
        code: 'SERVER_ERROR',
        timestamp: new Date().toISOString(),
        requestId: Math.random().toString(36).substring(2, 15)
    });
});

// 503 Service Unavailable 
app.post('/api/maintenance', (req, res) => {
    try {
        const { enable } = req.body;
        serverMaintenance = Boolean(enable);

        res.status(200).json({
            success: true,
            message: `Maintenance mode ${serverMaintenance ? 'enabled' : 'disabled'}`,
            maintenanceMode: serverMaintenance,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        res.status(500).json({
            error: 'Internal Server Error',
            message: 'Failed to toggle maintenance mode',
            code: 'MAINTENANCE_ERROR'
        });
    }
});

// 405 Method Not Allowed
app.all('/api/read-only', (req, res) => {
    if (req.method !== 'GET') {
        return res.status(405).json({
            error: 'Method Not Allowed',
            message: `${req.method} method is not allowed for this endpoint`,
            allowedMethods: ['GET'],
            code: 'METHOD_NOT_ALLOWED'
        });
    }

    res.status(200).json({
        success: true,
        message: 'This is a read-only endpoint',
        method: req.method,
        timestamp: new Date().toISOString()
    });
});

// API Documentation endpoint
app.get('/api/docs', (req, res) => {
    res.status(200).json({
        apiName: 'Postika Task - REST API Response Codes Demo',
        version: '1.0.0',
        endpoints: [
            { method: 'GET', path: '/health', description: 'Health check' },
            { method: 'GET', path: '/api/users', description: 'Get all users' },
            { method: 'GET', path: '/api/users/:userId', description: 'Get user by ID' },
            { method: 'POST', path: '/api/users', description: 'Create new user' },
            { method: 'PUT', path: '/api/users/:userId', description: 'Update user' },
            { method: 'DELETE', path: '/api/users/:userId', description: 'Delete user (requires auth)' },
            { method: 'GET', path: '/api/limited-resource', description: 'Rate limited resource' },
            { method: 'POST', path: '/api/users/validate', description: 'Validate user data' },
            { method: 'GET', path: '/api/server-error', description: 'Simulate server error' },
            { method: 'POST', path: '/api/maintenance', description: 'Toggle maintenance mode' },
            { method: 'GET', path: '/api/read-only', description: 'Read-only endpoint' },
            { method: 'GET', path: '/api/docs', description: 'API documentation' }
        ],
        statusCodes: {
            '2xx': ['200 OK', '201 Created', '204 No Content'],
            '4xx': ['400 Bad Request', '401 Unauthorized', '403 Forbidden', '404 Not Found', '405 Method Not Allowed', '409 Conflict', '422 Unprocessable Entity', '429 Too Many Requests'],
            '5xx': ['500 Internal Server Error', '503 Service Unavailable']
        }
    });
});

// 404 Not Found
app.use('*', (req, res) => {
    res.status(404).json({
        error: 'Not Found',
        message: `Cannot ${req.method} ${req.originalUrl}`,
        code: 'ENDPOINT_NOT_FOUND',
        suggestion: 'Check /api/docs for available endpoints',
        availableEndpoints: [
            'GET /health',
            'GET /api/users',
            'GET /api/users/:userId',
            'POST /api/users',
            'PUT /api/users/:userId',
            'DELETE /api/users/:userId',
            'GET /api/limited-resource',
            'POST /api/users/validate',
            'GET /api/server-error',
            'POST /api/maintenance',
            'GET /api/read-only',
            'GET /api/docs'
        ]
    });
});

app.use((err, req, res, next) => {
    console.error('Unhandled Error:', err.stack);
    res.status(500).json({
        error: 'Internal Server Error',
        message: 'Something went wrong!',
        code: 'UNHANDLED_ERROR',
        timestamp: new Date().toISOString()
    });
});

process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down gracefully');
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('SIGINT received, shutting down gracefully');
    process.exit(0);
});

app.listen(PORT, '0.0.0.0', () => {
    console.log('REST API Server Details:');
    console.log(`   Health Check: /health`);
    console.log(`   API Docs: /api/docs`);
    console.log('');
    console.log('Available API Endpoints:');
    console.log('   GET    /health');
    console.log('   GET    /api/users');
    console.log('   GET    /api/users/:userId');
    console.log('   POST   /api/users');
    console.log('   PUT    /api/users/:userId');
    console.log('   DELETE /api/users/:userId');
    console.log('   GET    /api/limited-resource');
    console.log('   POST   /api/users/validate');
    console.log('   GET    /api/server-error');
    console.log('   POST   /api/maintenance');
    console.log('   GET    /api/read-only');
    console.log('   GET    /api/docs');
});