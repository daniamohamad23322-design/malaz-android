"""اختبار سكربتات CI: أسرار التوقيع، مزامنة الإصدار، ومطابقة شهادة AAB."""
import os,sys,re,json,shutil,subprocess,tempfile,pathlib,zipfile
R=pathlib.Path(__file__).parent.parent.resolve(); fails=0
def check(n,c,d=''):
    global fails
    fails+=not c; print(('PASS ' if c else 'FAIL ')+n+('' if c else ' '+str(d)[:300]))
def run(cmd,env=None): return subprocess.run(cmd,capture_output=True,text=True,env={**os.environ,**(env or {})})
t=pathlib.Path(tempfile.mkdtemp())
names=['KS_BASE64','KS_PASS','KS_ALIAS','KS_KEY_PASS']
def signing(n,ref):
    out=t/'o'; out.write_text('')
    e={k:('v' if i<n else '') for i,k in enumerate(names)}
    r=run(['bash',str(R/'ci/check_signing.sh')],{**e,'GITHUB_REF_TYPE':ref,'GITHUB_OUTPUT':str(out)}); return r.returncode,out.read_text().strip()
for ref in ('branch','tag'):
    for n in (1,2,3): check(f'توقيع جزئي ({n}/4) على {ref} يوقف البناء',signing(n,ref)[0]!=0)
check('tag بلا أسرار يفشل',signing(0,'tag')[0]!=0)
check('فرع بلا أسرار = debug',signing(0,'branch')==(0,'signed=false'))
check('أربعة أسرار = موقّع',signing(4,'tag')==(0,'signed=true'))
shutil.copytree(R/'www',t/'www')
def stamp(*a): return run([sys.executable,str(R/'ci/set_version.py'),'--www',str(t/'www'),*a])
def vals():
    f=lambda n:(t/'www'/n).read_text(encoding='utf-8')
    return (re.search(r"VERSION = '([^']+)'",f('app-version.js')).group(1),json.loads(f('version.json'))['version'],re.search(r"CACHE_NAME = '([^']+)'",f('sw.js')).group(1))
a=stamp('--version','44'); v=vals()
check('الإصدار متطابق في الملفات الثلاثة',v[0]==v[1]=='44' and v[2].startswith('malaz-v44-'),(v,a.stderr))
stamp(); check('إعادة التشغيل لا تغيّر الاسم',vals()==v)
(t/'www/net-status.js').write_text((t/'www/net-status.js').read_text(encoding='utf-8')+'\n//x',encoding='utf-8'); stamp()
check('تغيّر المحتوى يغيّر اسم الكاش',vals()[2]!=v[2])
check('إصدار غير صالح مرفوض',stamp('--version','v44;x').returncode!=0)
def keytool(*a): return run(['keytool','-J-Duser.language=en',*a])
def jar(ks):
    keytool('-genkeypair','-keystore',str(t/ks),'-storepass','pass123','-keypass','pass123','-alias','k','-keyalg','RSA','-keysize','2048','-dname','CN='+ks,'-validity','30')
    p=t/(ks+'.aab')
    with zipfile.ZipFile(p,'w') as z: z.writestr('a.txt','x')
    r=run(['java','-m','jdk.jartool/sun.security.tools.jarsigner.Main','-keystore',str(t/ks),'-storepass','pass123',str(p),'k'])
    fp=re.search(r'SHA256:\s*([0-9A-F:]+)',keytool('-list','-v','-keystore',str(t/ks),'-storepass','pass123').stdout).group(1)
    return p,fp.replace(':','').lower()
p1,f1=jar('one'); p2,f2=jar('two'); (t/'c').write_text(f1+'\n')
r=run(['bash',str(R/'ci/check_aab_cert.sh'),str(p1),str(t/'c')]); check('AAB بنفس الشهادة يُقبل',r.returncode==0,r.stdout+r.stderr)
check('AAB بشهادة مختلفة يُرفض',run(['bash',str(R/'ci/check_aab_cert.sh'),str(p2),str(t/'c')]).returncode!=0)
import yaml
for f in (R/'.github/workflows').glob('*.yml'): yaml.safe_load(f.read_text(encoding='utf-8'))
check('ملفات workflow صالحة YAML',True)
print('FAILED:',fails); sys.exit(1 if fails else 0)
