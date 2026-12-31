/** WhatsApp client and number parsing. Meta is replaced by a stub: nothing is sent. */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';

Object.assign(process.env, { WHATSAPP_ENABLED: 'true', WHATSAPP_PHONE_NUMBER_ID: '111', WHATSAPP_ACCESS_TOKEN: 'tok', WHATSAPP_API_VERSION: 'v25.0', WHATSAPP_ADMIN_RECIPIENTS: '+9779800000001' });
const lib = import('../src/lib/whatsapp');
const config = import('../src/config/whatsapp');

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
const reply = (status: number, body: unknown) => {
  const calls: { url: string; init: RequestInit }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  }) as typeof fetch;
  return calls;
};
const message = { to: '9779800000001', template: 'tpl', language: 'en_US', bodyParams: ['New booking', ' a\n\tb     c ', ''], buttonParam: 'id/1', reference: 'row1' };

test('sends the template request Meta expects and returns its message id', async () => {
  const calls = reply(200, { messages: [{ id: 'wamid.1' }] });
  assert.equal(await (await lib).deliverWhatsApp(message), 'wamid.1');
  assert.equal(calls[0]!.url, 'https://graph.facebook.com/v25.0/111/messages');
  assert.equal((calls[0]!.init.headers as Record<string, string>).Authorization, 'Bearer tok');
  const body = JSON.parse(calls[0]!.init.body as string);
  assert.deepEqual([body.to, body.biz_opaque_callback_data, body.template.name, body.template.language.code], ['9779800000001', 'row1', 'tpl', 'en_US']);
  assert.deepEqual(body.template.components[0].parameters.map((p: { text: string }) => p.text), ['New booking', 'a b c', '—']);
  assert.deepEqual(body.template.components[1], { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: 'id%2F1' }] });
});

test('tells temporary failures from permanent ones, without leaking the token', async () => {
  const { deliverWhatsApp, WhatsAppError } = await lib;
  const cases: [number, unknown, boolean, number | null][] = [
    [400, { error: { code: 131026, message: 'Undeliverable' } }, false, 131026],
    [404, { error: { code: 132001, message: 'No template' } }, false, 132001],
    [401, { error: { code: 190, message: 'Token expired' } }, true, 190],
    [429, { error: { code: 130429, message: 'Rate limit' } }, true, 130429],
    [502, '<html>Bad gateway</html>', true, null],
    [500, 'null', true, null],
    [200, {}, true, null],
  ];
  for (const [status, body, retryable, code] of cases) {
    reply(status, body);
    await assert.rejects(deliverWhatsApp(message), (e: unknown) => {
      assert.ok(e instanceof WhatsAppError);
      assert.deepEqual([e.retryable, e.code], [retryable, code]);
      assert.doesNotMatch(e.message, /\btok\b/);
      return true;
    });
  }
  globalThis.fetch = (async () => { throw new Error('ETIMEDOUT'); }) as typeof fetch;
  await assert.rejects(deliverWhatsApp(message), (e: unknown) => e instanceof WhatsAppError && e.retryable);
});

test('long text is shortened without splitting characters', async () => {
  const { templateText } = await lib;
  assert.equal(templateText('x'.repeat(100)).length, 100);
  assert.equal(templateText('🙏'.repeat(101)), `${'🙏'.repeat(99)}…`);
});

test('recipients are normalised, de-duplicated and invalid ones dropped', async () => {
  const { parseRecipients } = await config;
  assert.deepEqual(parseRecipients('+977 980-000-0001, 9779800000001,, 0980, abc, +1 (555) 000-1111'), ['9779800000001', '15550001111']);
});
