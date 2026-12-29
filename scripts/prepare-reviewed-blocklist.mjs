// Operates on a previously downloaded official release wheel. Does not fetch
// a credential dataset or execute the wheel; publishes only a defensive digest artifact.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {gunzipSync} from 'node:zlib';
import {Buffer} from 'node:buffer';
import console from 'node:console';
import process from 'node:process';

const [wheel,out,licenseOut]=process.argv.slice(2);
if(!wheel||!out||!licenseOut)throw Error('Supply the verified Django 5.2.20 wheel and new artifact/license output paths');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const release='3b06f7a4843dea6bc14e33daf2044a40dc6df8c2105765ea03a29c64b61be0e0';
const listHash='3c1baed62596de36860824eb3f436d5932d37ca8b06e59df78f5a44ec175afe4';
const licenseHash='b846415d1b514e9c1dff14a22deb906d794bc546ca6129f950a18cd091e2a669';
if(sha(readFileSync(wheel))!==release)throw Error('Django official wheel checksum mismatch');
function extract(member){
 const r=spawnSync('python3',['-c','import sys,zipfile;sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]))',wheel,member],{maxBuffer:1024*1024,timeout:10000});
 if(r.status!==0)throw Error('Official wheel resource extraction failed');
 return r.stdout;
}
const packed=extract('django/contrib/auth/common-passwords.txt.gz');
const license=extract('django-5.2.20.dist-info/licenses/LICENSE');
if(sha(packed)!==listHash||sha(license)!==licenseHash)throw Error('Published resource or license checksum mismatch');
const entries=new Set(gunzipSync(packed).toString('utf8').split(/\r?\n/).map(s=>s.trim().normalize('NFKC').toLowerCase()).filter(Boolean));
if(!entries.size)throw Error('Empty reviewed blocklist');
const membershipKeys=[...entries].map(value=>createHash('sha256').update('exgym-blocklist-v1\0','utf8').update(value,'utf8').digest()).sort(Buffer.compare);
const artifact=Buffer.concat([Buffer.from('EXGYM-BLOCKLIST-SHA256-V1\n'),...membershipKeys]);
writeFileSync(out,artifact,{flag:'wx',mode:0o644});writeFileSync(licenseOut,license,{flag:'wx',mode:0o644});
console.log(JSON.stringify({entries:entries.size,artifactBytes:artifact.length,artifactSha256:sha(artifact),wheelSha256:release,licenseSha256:licenseHash}));
