function createSupportController(emailService) {
  function getSupportConfig(_req, res) {
    res.json(emailService.getPublicConfig());
  }

  async function sendSupportMessage(req, res, next) {
    try {
      await emailService.sendSupportMessage(req.validatedBody);
      res.status(202).json({ message: 'Your support request was accepted by the email service.' });
    } catch (error) {
      next(error);
    }
  }

  return { getSupportConfig, sendSupportMessage };
}

module.exports = { createSupportController };
