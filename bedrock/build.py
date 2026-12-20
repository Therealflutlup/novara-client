import json, os, uuid, zipfile, random
from PIL import Image, ImageDraw
R=os.path.dirname(os.path.abspath(__file__))
ids_file=os.path.join(R,'uuids.json')
ids=json.load(open(ids_file)) if os.path.exists(ids_file) else {k:str(uuid.uuid4()) for k in ['bp','bp_data','bp_script','rp','rp_res']}
json.dump(ids,open(ids_file,'w'),indent=1)
VER=[1,0,0]; MIN=[1,21,90]
def w(path,obj):
    full=os.path.join(R,path); os.makedirs(os.path.dirname(full),exist_ok=True)
    if isinstance(obj,(dict,list)): json.dump(obj,open(full,'w',encoding='utf-8'),indent=2,ensure_ascii=False)
    else: open(full,'w',encoding='utf-8').write(obj)

# ---------- Manifeste ----------
w('GranitBP/manifest.json',{"format_version":2,"header":{"name":"Granit-Pack (Verhalten)","description":"Granit-Kompass, Wegpunkte, Granit-Schwert und mehr – granit-client.de","uuid":ids['bp'],"version":VER,"min_engine_version":MIN},
 "modules":[{"type":"data","uuid":ids['bp_data'],"version":VER},{"type":"script","language":"javascript","uuid":ids['bp_script'],"version":VER,"entry":"scripts/main.js"}],
 "dependencies":[{"uuid":ids['rp'],"version":VER},{"module_name":"@minecraft/server","version":"2.0.0"},{"module_name":"@minecraft/server-ui","version":"2.0.0"}],
 "metadata":{"authors":["Granit"],"url":"https://granit-client.de"}})
w('GranitRP/manifest.json',{"format_version":2,"header":{"name":"Granit-Pack (Aussehen)","description":"Texturen und Namen für den Granit-Pack","uuid":ids['rp'],"version":VER,"min_engine_version":MIN},
 "modules":[{"type":"resources","uuid":ids['rp_res'],"version":VER}],"dependencies":[{"uuid":ids['bp'],"version":VER}],"metadata":{"authors":["Granit"],"url":"https://granit-client.de"}})

FV="1.21.40"
def item(iid, icon, comps, cat="items", group=None):
    d={"identifier":"granit:"+iid,"menu_category":{"category":cat}}
    if group: d["menu_category"]["group"]=group
    c={"minecraft:icon":icon,"minecraft:display_name":{"value":f"item.granit.{iid}.name"}}; c.update(comps)
    w(f'GranitBP/items/{iid}.json',{"format_version":FV,"minecraft:item":{"description":d,"components":c}})
item('granit_kristall','granit_kristall',{"minecraft:max_stack_size":64})
item('granit_schwert','granit_schwert',{"minecraft:max_stack_size":1,"minecraft:hand_equipped":True,"minecraft:damage":8,
  "minecraft:durability":{"max_durability":1800},"minecraft:enchantable":{"slot":"sword","value":15},
  "minecraft:repairable":{"repair_items":[{"items":["granit:granit_kristall"],"repair_amount":450}]}},"equipment","minecraft:itemGroup.name.sword")
item('granit_kompass','granit_kompass',{"minecraft:max_stack_size":1,"minecraft:cooldown":{"category":"granit_menu","duration":0.5},"minecraft:glint":True},"equipment")

def block(bid, tex, extra):
    c={"minecraft:destructible_by_mining":{"seconds_to_destroy":2.5},"minecraft:destructible_by_explosion":{"explosion_resistance":30},
       "minecraft:material_instances":{"*":{"texture":tex,"render_method":"opaque"}},"minecraft:map_color":"#4a4c52",
       "minecraft:display_name":f"tile.granit.{bid}.name"}
    c.update(extra)
    w(f'GranitBP/blocks/{bid}.json',{"format_version":FV,"minecraft:block":{"description":{"identifier":"granit:"+bid,"menu_category":{"category":"construction"}},"components":c}})
block('granit_block','granit_block',{})
block('granit_lampe','granit_lampe',{"minecraft:light_emission":15,"minecraft:map_color":"#ef8a3a"})

def shaped(rid, pattern, key, result, count=1, unlock="granit:granit_kristall"):
    w(f'GranitBP/recipes/{rid}.json',{"format_version":"1.20.10","minecraft:recipe_shaped":{"description":{"identifier":"granit:"+rid},"tags":["crafting_table"],
      "pattern":pattern,"key":{k:{"item":v} for k,v in key.items()},"unlock":[{"item":unlock}],"result":{"item":result,"count":count}}})
def shapeless(rid, ingr, result, count=1, unlock="minecraft:amethyst_shard"):
    w(f'GranitBP/recipes/{rid}.json',{"format_version":"1.20.10","minecraft:recipe_shapeless":{"description":{"identifier":"granit:"+rid},"tags":["crafting_table"],
      "ingredients":[{"item":i} for i in ingr],"unlock":[{"item":unlock}],"result":{"item":result,"count":count}}})
shapeless('kristall',['minecraft:amethyst_shard','minecraft:diamond'],'granit:granit_kristall',2)
shaped('schwert',[" K "," K "," S "],{"K":"granit:granit_kristall","S":"minecraft:stick"},'granit:granit_schwert')
shapeless('kompass',['minecraft:compass','granit:granit_kristall'],'granit:granit_kompass',1,"minecraft:compass")
shaped('block',["KKK","KKK","KKK"],{"K":"granit:granit_kristall"},'granit:granit_block')
shapeless('kristall_zurueck',['granit:granit_block'],'granit:granit_kristall',9,"granit:granit_block")
shaped('lampe',[" K ","KGK"," K "],{"K":"granit:granit_kristall","G":"minecraft:glowstone"},'granit:granit_lampe',2)

# ---------- Aussehen ----------
w('GranitRP/textures/item_texture.json',{"resource_pack_name":"granit","texture_name":"atlas.items","texture_data":{
  "granit_kristall":{"textures":"textures/items/granit_kristall"},"granit_schwert":{"textures":"textures/items/granit_schwert"},"granit_kompass":{"textures":"textures/items/granit_kompass"}}})
w('GranitRP/textures/terrain_texture.json',{"resource_pack_name":"granit","texture_name":"atlas.terrain","padding":8,"num_mip_levels":4,"texture_data":{
  "granit_block":{"textures":"textures/blocks/granit_block"},"granit_lampe":{"textures":"textures/blocks/granit_lampe"}}})
w('GranitRP/blocks.json',{"format_version":"1.21.40","granit:granit_block":{"sound":"stone"},"granit:granit_lampe":{"sound":"glass"}})
names={'de_DE':{"item.granit.granit_kristall.name":"Granit-Kristall","item.granit.granit_schwert.name":"Granit-Schwert","item.granit.granit_kompass.name":"Granit-Kompass","tile.granit.granit_block.name":"Granit-Block","tile.granit.granit_lampe.name":"Granit-Lampe","pack.name":"Granit-Pack","pack.description":"Granit für Bedrock"},
       'en_US':{"item.granit.granit_kristall.name":"Granite Crystal","item.granit.granit_schwert.name":"Granite Sword","item.granit.granit_kompass.name":"Granite Compass","tile.granit.granit_block.name":"Granite Block","tile.granit.granit_lampe.name":"Granite Lamp","pack.name":"Granit Pack","pack.description":"Granit for Bedrock"}}
for lang,d in names.items():
    txt="\n".join(f"{k}={v}" for k,v in d.items())+"\n"
    w(f'GranitRP/texts/{lang}.lang',txt); w(f'GranitBP/texts/{lang}.lang',txt)
w('GranitRP/texts/languages.json',list(names)); w('GranitBP/texts/languages.json',list(names))

# ---------- Pixel-Texturen 16x16 ----------
O=(239,138,58,255); O2=(255,182,107,255); D=(40,41,46,255); G1=(74,76,82,255); G2=(98,100,108,255); P=(150,80,230,255); P2=(205,160,255,255); T=(0,0,0,0)
def save(img,path):
    full=os.path.join(R,path); os.makedirs(os.path.dirname(full),exist_ok=True); img.save(full)
random.seed(7)
# Kristall
k=Image.new('RGBA',(16,16),T); d=ImageDraw.Draw(k)
d.polygon([(8,1),(13,6),(8,15),(3,6)],fill=O,outline=(150,70,20,255)); d.polygon([(8,1),(8,15),(3,6)],fill=(214,110,40,255)); d.line([(6,4),(7,3)],fill=O2); d.point((9,5),fill=(255,230,190,255))
save(k,'GranitRP/textures/items/granit_kristall.png')
# Schwert (Neon-Schatten)
s=Image.new('RGBA',(16,16),T); d=ImageDraw.Draw(s)
for i in range(9): d.point((14-i,1+i),fill=P2 if i%3==0 else P); d.point((13-i,1+i),fill=(70,30,120,255)); d.point((14-i,2+i),fill=(110,50,190,255))
d.line([(3,9),(7,13)],fill=O); d.line([(2,10),(6,14)],fill=(150,70,20,255))
d.line([(4,12),(1,15)],fill=D); d.point((2,13),fill=G2); d.point((1,15),fill=O)
save(s,'GranitRP/textures/items/granit_schwert.png')
# Kompass
c=Image.new('RGBA',(16,16),T); d=ImageDraw.Draw(c)
d.ellipse([1,1,14,14],fill=D,outline=G2); d.ellipse([3,3,12,12],fill=(60,62,68,255)); d.polygon([(8,3),(10,8),(8,8)],fill=O); d.polygon([(8,12),(6,8),(8,8)],fill=(200,200,200,255)); d.point((8,8),fill=O2)
save(c,'GranitRP/textures/items/granit_kompass.png')
# Granit-Block
b=Image.new('RGBA',(16,16),G1)
for y in range(16):
    for x in range(16):
        r=random.random(); b.putpixel((x,y), O if r<0.06 else G2 if r<0.3 else D if r<0.42 else (66,68,74,255))
save(b,'GranitRP/textures/blocks/granit_block.png')
l=b.copy(); d=ImageDraw.Draw(l); d.rectangle([3,3,12,12],fill=(255,200,130,255)); d.rectangle([5,5,10,10],fill=(255,240,200,255)); d.rectangle([3,3,12,12],outline=O)
save(l,'GranitRP/textures/blocks/granit_lampe.png')
icon=Image.open('/home/claude/novara-client/backend/app/icon-512.png').convert('RGB').resize((256,256),Image.LANCZOS)
save(icon,'GranitRP/pack_icon.png'); save(icon,'GranitBP/pack_icon.png')

# ---------- .mcaddon ----------
os.makedirs(os.path.join(R,'dist'),exist_ok=True)
out=os.path.join(R,'dist','Granit-Pack.mcaddon')
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
    for pack in ['GranitBP','GranitRP']:
        for root,_,files in os.walk(os.path.join(R,pack)):
            for f in files:
                full=os.path.join(root,f); z.write(full,os.path.relpath(full,R))
print(out, os.path.getsize(out))
