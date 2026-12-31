/**
 * The server's own resolver has no upstream, so outside names fail to resolve. This retries a failed
 * lookup against public DNS inside this process only; system settings stay as they are.
 */
const dns = require('dns');

if (!dns.lookup.publicFallback) {
  const system = dns.lookup;
  const resolver = new dns.Resolver({ timeout: 3000, tries: 2 });
  resolver.setServers(['8.8.8.8', '1.1.1.1']);
  dns.lookup = function lookup(hostname, options, callback) {
    const done = typeof options === 'function' ? options : callback;
    const opts = typeof options === 'function' ? {} : options;
    return system.call(dns, hostname, opts, (error, ...found) => {
      if (!error || !hostname.includes('.')) return done(error, ...found);
      resolver.resolve4(hostname, (failed, addresses) => {
        if (failed || !addresses.length) return done(error, ...found);
        if (opts && opts.all) return done(null, addresses.map(address => ({ address, family: 4 })));
        return done(null, addresses[0], 4);
      });
    });
  };
  dns.lookup.publicFallback = true;
}
