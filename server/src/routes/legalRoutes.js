const express = require('express');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { LEGAL_EFFECTIVE_DATE, LEGAL_VERSION } = require('../../../src/config/legalConfig.cjs');

const router = express.Router();
const publicDirectory = path.join(__dirname, '../../public');

function serveLegalPage(filename, res, next) {
  readFile(path.join(publicDirectory, filename), 'utf8')
    .then((html) => {
      res.type('html').send(html
        .replaceAll('{{LEGAL_VERSION}}', LEGAL_VERSION)
        .replaceAll('{{LEGAL_EFFECTIVE_DATE}}', LEGAL_EFFECTIVE_DATE));
    })
    .catch(next);
}

router.get('/privacy-policy', (_req, res, next) => {
  res.set('X-Legal-Version', LEGAL_VERSION);
  serveLegalPage('privacy-policy.html', res, next);
});

router.get('/terms', (_req, res, next) => {
  res.set('X-Legal-Version', LEGAL_VERSION);
  serveLegalPage('terms.html', res, next);
});

router.get('/legal-assets/legal.css', (_req, res, next) => {
  res.type('css').sendFile(path.join(publicDirectory, 'legal.css'), (error) => {
    if (error) next(error);
  });
});

module.exports = router;
