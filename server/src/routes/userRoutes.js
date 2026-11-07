const express = require('express');
const { getCurrentUser, updateCurrentUser, deleteCurrentUser } = require('../controllers/userController');
const authenticate = require('../middleware/authenticate');
const requireDatabase = require('../middleware/requireDatabase');
const requireActiveUser = require('../middleware/requireActiveUser');
const validateBody = require('../middleware/validateBody');
const { updateProfileSchema, deleteAccountSchema } = require('../validation/authSchemas');

const router = express.Router();

router.get('/me', authenticate, requireDatabase, requireActiveUser, getCurrentUser);
router.patch('/me', authenticate, validateBody(updateProfileSchema), requireDatabase, requireActiveUser, updateCurrentUser);
router.delete('/me', authenticate, requireDatabase, validateBody(deleteAccountSchema), deleteCurrentUser);

module.exports = router;
