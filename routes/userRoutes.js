import express from 'express';
import { protect, authorizePermission } from '../middleware/authMiddleware.js';
import {
  getUsers,
  getUserById,
  createUser,
  updateUser,
  deleteUser
} from '../controllers/userController.js';

const router = express.Router();

// Apply authentication middleware to all routes
router.use(protect);

// GET /api/users - Get all users
router.get('/', getUsers);

// GET /api/users/:id - Get user by ID
router.get('/:id', getUserById);

// POST /api/users - Create new user
router.post('/', createUser);

// PUT /api/users/:id - Update user
router.put('/:id', authorizePermission("User Management", "Request Record Change"), updateUser);

// DELETE /api/users/:id - Delete user
router.delete('/:id', authorizePermission("User Management", "Delete Records"), deleteUser);

export default router;
