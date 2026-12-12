// 毎朝の復習の通知を送る。通知の中身（復習の数）は iPhone 側で数える。
// iPhone 側の登録が切れていたら（404/410）、登録ファイルを消して成功で終わる。
// アプリの設定画面が「まだ登録されていません」に戻るので、もう一度オンにすれば直る。
// `node tools/notify.mjs --forget <endpoint>`: 登録が同じ endpoint のままなら消す（ワークフロー用）。
import fs from 'node:fs';
import path from 'node:path';
import { loadMeta, readSealed, DATA } from './lib/crypto.mjs';
import webpush from 'web-push';

const { key } = await loadMeta();
const push = await readSealed(key, 'push.enc.json', null);

if (process.argv[2] === '--forget') {
  // 送信後に新しく登録し直していたら、新しい方は消さない
  if (push?.subscription?.endpoint === process.argv[3]) {
    fs.rmSync(path.join(DATA, 'push.enc.json'));
    console.log('切れた通知の登録を消しました');
  }
  process.exit(0);
}

if (!push) { console.log('通知の登録がまだありません'); process.exit(0); }
const vapid = await readSealed(key, 'vapid.enc.json', null);
if (!vapid) { console.error('data/vapid.enc.json がありません。「Update catalog」を実行してください'); process.exit(1); }
webpush.setVapidDetails('mailto:noreply@example.com', vapid.publicKey, vapid.privateKey);
try {
  await webpush.sendNotification(push.subscription, JSON.stringify({ type: 'daily' }), { TTL: 6 * 3600, urgency: 'normal' });
  console.log('通知を送りました');
} catch (e) {
  if (e.statusCode === 404 || e.statusCode === 410) {
    console.log(`::warning::iPhoneの通知の登録が切れていました（${e.statusCode}）。アプリの設定で、通知をもう一度オンにしてください`);
    if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `gone=${push.subscription.endpoint}\n`);
    process.exit(0);
  }
  console.error('通知を送れませんでした', e.statusCode ?? '', e.body ?? e.message);
  process.exit(1);
}
