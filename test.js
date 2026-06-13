require('fs').readFile('.env.local', 'utf8', (e, d) => {
  const k = d.split('"')[1];
  fetch('https://generativelanguage.googleapis.com/v1beta/models?key=' + k)
    .then(r => r.json())
    .then(j => console.log(j.models ? j.models.map(m => m.name).join(', ') : j));
});
