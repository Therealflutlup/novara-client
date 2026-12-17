import re,sys
src=open('/home/claude/repo26/mod-26.3/src/main/java/de/flutlup/novara/emote/Emotes.java').read()
body=src[src.index('    private static final float PI'):src.rindex('}')]
defs=re.findall(r'def\("(\w+)", "([^"]+)", ([\d.]+)f, (true|false)\)',src)
s=body
s=re.sub(r'(\d+(?:\.\d+)?)f\b',r'\1',s)
s=re.sub(r'\b(\d*\.\d+|\d+)f\b',r'\1',s)
s=s.replace('private static final float PI = (float) Math.PI;','const PI = Math.PI;')
s=re.sub(r'(?:public |private )?static (?:float|void) (\w+)\(([^)]*)\)',lambda m:'function '+m.group(1)+'('+', '.join(a.split()[-1] for a in m.group(2).split(',') if a.strip())+')',s)
s=s.replace('float... k','...k')
s=re.sub(r'function keys\(t, k\)','function keys(t, ...k)',s)
s=re.sub(r'\bfloat\[\] ','const ',s)
s=re.sub(r'\bModelPart\[\] ','const ',s)
s=re.sub(r'\b(float|int|Def) ','let ',s)
s=re.sub(r'= \{([^}]*)\}',r'= [\1]',s)
s=s.replace('(int) ph','Math.floor(ph)').replace('(int) (t / 2.5)','Math.floor(t / 2.5)').replace('(ph - (int) ph)','(ph - Math.floor(ph))')
s=s.replace('Mth.clamp','clamp').replace('Mth.lerp','lerp').replace('Mth.sin','Math.sin').replace('Mth.cos','Math.cos')
s=s.replace('ALL.get(id)','ALL[id]').replace('d.seconds()','d.seconds').replace('d.loop()','d.loop')
s=re.sub(r'case ("\w+") -> \{',r'case \1: {',s)
s=re.sub(r'case ("\w+") -> (mix\([^;]*;)',r'case \1: { \2 break; }',s)
s=s.replace('default -> {}','default: break;')
# add break after each case block: closing "            }" at case indentation
s=re.sub(r'\n            \}\n(?=            (case|default))',r'\n            break; }\n',s)
s=re.sub(r'/\*\*.*?\*/','',s,flags=re.S)
s=s.replace('ModelPart ','').replace('HumanoidModel<?> ','')
for w in ['private ','public ','static ']: s=s.replace(w,'')
assert 'float' not in s and '->' not in s, [l for l in s.split('\n') if 'float' in l or '->' in l]
js='''// Automatisch aus Emotes.java der Mod erzeugt (port/emotes_js.py) – gleiche Animationen wie im Spiel.
window.GRANIT_EMOTES = (function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (f, a, b) => a + (b - a) * f;
  const ALL = {%s};
%s
  return { ALL, apply };
})();
'''%(', '.join(f"{i}: {{ id: '{i}', name: '{n}', seconds: {sec}, loop: {l} }}" for i,n,sec,l in defs), s)
open(sys.argv[1],'w').write(js)
