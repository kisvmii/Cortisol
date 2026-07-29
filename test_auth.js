const http = require('http');
function post(path, body){
  return new Promise((resolve, reject)=>{
    const data = JSON.stringify(body);
    const opts = { hostname: 'localhost', port: 3000, path, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } };
    const req = http.request(opts, res=>{
      let body=''; res.on('data', c=> body+=c); res.on('end', ()=>{
        let json=null; try{ json = JSON.parse(body); }catch(e){}
        resolve({ status: res.statusCode, body: json || body });
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

(async ()=>{
  try{
    console.log('Attempting signup...');
    const signup = await post('/api/auth/signup', { name: 'AI Test', email: 'test+auth@example.com', password: 'Passw0rd!' });
    console.log('SIGNUP:', JSON.stringify(signup, null, 2));

    console.log('Attempting login...');
    const login = await post('/api/auth/login', { email: 'test+auth@example.com', password: 'Passw0rd!' });
    console.log('LOGIN:', JSON.stringify(login, null, 2));
  }catch(e){ console.error('ERR', e); process.exit(1); }
})();
