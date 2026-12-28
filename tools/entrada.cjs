// `rolLmath` lo pone el envoltorio de build.cjs: main.js es a la vez el plugin y el código de su worker del CAS.
/* global rolLmath */
if (rolLmath === 'cas') require('../src/host/cas/worker.ts');
else module.exports = require('../main.ts');
