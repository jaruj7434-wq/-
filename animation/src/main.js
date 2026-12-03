// エピソード切り替え: index.html?ep=ep02_tower のように指定する
const ep = new URLSearchParams(location.search).get('ep') || 'ep02_tower';
if (!/^[a-z0-9_]+$/.test(ep)) throw new Error(`bad episode name: ${ep}`);
await import(`./episodes/${ep}.js`);
