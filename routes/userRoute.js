const express = require('express');
const router = express.Router();
const userController = require('../controllers/UserController');

router.post('/register', userController.create);
router.post('/login', userController.login);
router.get('/', userController.getAll);
router.get('/email/:email', userController.getByEmail);
router.get('/:id', userController.getById);
router.put('/:id', userController.update);
router.patch('/:id/password', userController.updatePassword);
router.delete('/:id', userController.delete);

module.exports = router;