import { donorApi } from '../features/donors/donor-api.js';
import('../features/chat/chatbot.js?v=33')
    .then(({ initChatbot }) => initChatbot())
    .catch(error => console.error('Could not initialize the public chatbot:', error));

const form = document.getElementById('verify-form');
const input = document.getElementById('verify-id');
const result = document.getElementById('verify-result');
const button = form.querySelector('button');
async function verify(id) {
    button.disabled = true;
    result.dataset.state = '';
    result.textContent = 'Checking document…';
    try {
        const record = await donorApi(`verify-document/${encodeURIComponent(id.toLowerCase())}`);
        result.dataset.state = 'valid';
        const title = document.createElement('strong');
        title.textContent = 'Verified issuance record';
        const dl = document.createElement('dl');
        for (const [label, value] of Object.entries({ 'Document': record.type === 'card' ? 'Donor card' : 'Donation certificate', 'Name': record.name, 'Donor ID': record.donorId, 'Blood group': record.bloodGroup, 'Last donation': record.lastDonation, 'Recorded total': record.total, 'Issued': new Date(record.issuedAt).toLocaleDateString() })) {
            const dt = document.createElement('dt'); const dd = document.createElement('dd');
            dt.textContent = label; dd.textContent = value ?? '—'; dl.append(dt, dd);
        }
        result.replaceChildren(title, dl);
    } catch (error) { result.dataset.state = 'error'; result.textContent = error.message || 'Unable to verify this document.'; }
    finally { button.disabled = false; }
}
form.addEventListener('submit', event => { event.preventDefault(); verify(input.value.trim()); });
const id = new URLSearchParams(location.search).get('id') || '';
if (/^[a-f0-9]{36}$/i.test(id)) { input.value = id; verify(id); }
