// The server of the standalone build reads its own variables for the address.
const [host, port] = (process.env.AWS_LAMBDA_HTTP_ENDPOINT ?? '127.0.0.1:3000').split(':');
process.env.HOSTNAME = host;
process.env.PORT = port;
require('./server.js');
