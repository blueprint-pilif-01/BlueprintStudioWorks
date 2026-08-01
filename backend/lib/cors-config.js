function parseCorsOrigins() {
  const productionOrigins = [
    'https://blueprintstudioworks.ro',
    'https://www.blueprintstudioworks.ro',
    'https://blueprint-studio-works.ro',
    'https://www.blueprint-studio-works.ro',
  ];
  // Only trust localhost dev origins outside production.
  const devOrigins =
    process.env.NODE_ENV === 'production'
      ? []
      : ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:5175'];
  const defaultOrigins = [...productionOrigins, ...devOrigins];

  const configured = [process.env.CORS_ORIGIN, process.env.FRONTEND_URL]
    .filter(Boolean)
    .join(',')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return [...new Set([...configured, ...defaultOrigins])];
}

function createCorsOptions(logFn = console.log) {
  const allowedOrigins = parseCorsOrigins();

  return {
    allowedOrigins,
    options: {
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        logFn(`CORS blocked origin: ${origin}`);
        return callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
      optionsSuccessStatus: 204,
    },
  };
}

function isPassengerRuntime() {
  return (
    typeof PhusionPassenger !== 'undefined'
    || process.env.PASSENGER_APP_ENV
    || process.env.PHUSION_PASSENGER
  );
}

module.exports = {
  parseCorsOrigins,
  createCorsOptions,
  isPassengerRuntime,
};
