export function contributionFromFiles({ files, permissions = [], intent = '', author = 'anonymous' }) {
  return {
    operation: 'add',
    author: { id: author },
    manifest: { permissions, intent, transparent: true },
    files
  };
}

export async function submitContribution(contribution, key, endpoint = '/api/review') {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-openrouter-key': key || '' },
    body: JSON.stringify(contribution)
  });
  if (!response.ok) throw new Error(`TRUE review ${response.status}`);
  return response.json();
}
