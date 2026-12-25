ALTER TABLE food_lookup ADD COLUMN image_url TEXT;

UPDATE food_lookup
SET image_url = CASE
    WHEN public.unaccent(lower(name)) ~ '(pho|bun |bun$|mien|hu tieu|mi tom|mi goi|mi y|pasta|ramen|udon)' THEN '/foods/noodle-pho.svg'
    WHEN public.unaccent(lower(name)) ~ '(banh |banh$|croissant|baguette|toast|pancake|waffle|muffin|donut|pizza|burger|sandwich|cheesecake|churros|baklava|flan|tiramisu|brownie)' THEN '/foods/bakery-cake.svg'
    WHEN public.unaccent(lower(name)) ~ '(com |com$|gao|xoi|chao|yen mach|ngo |bap |khoai|ngu coc|granola)' THEN '/foods/rice-grain.svg'
    WHEN public.unaccent(lower(name)) ~ '(ca |ca$|tom|cua|muc|ngheu|so |hau|bach tuoc|hai san|ca hoi|ca ngu|ca thu|ca loc|ca basa|ca ro)' THEN '/foods/seafood.svg'
    WHEN public.unaccent(lower(name)) ~ '(trung|dau phu|dau hu|tau hu)' THEN '/foods/egg-tofu.svg'
    WHEN public.unaccent(lower(name)) ~ '(thit |thit$|bo |ga |vit |heo |lon |suon|uc ga|dui ga|gio |cha |nem |xuc xich|pate|thit xong khoi|ba chi|nac vai)' THEN '/foods/meat-poultry.svg'
    WHEN public.unaccent(lower(name)) ~ '(sua |sua$|pho mai|phomai|bo |yogurt|tra |ca phe|nuoc ep|sinh to|nuoc dua|nuoc ngot|bia|ruou|matcha|cacao)' THEN '/foods/dairy-drink.svg'
    WHEN public.unaccent(lower(name)) ~ '(canh |sup |lau |nuoc dung)' THEN '/foods/soup-broth.svg'
    WHEN public.unaccent(lower(name)) ~ '(dau den|dau xanh|dau do|dau nanh|dau tuong|dau phong|lac |hat |hanh nhan|oc cho|hat dieu|macca|chia|me den|vung)' THEN '/foods/beans-nuts.svg'
    WHEN public.unaccent(lower(name)) ~ '(cam |cam$|tao |chuoi|buoi|du du|xoai|dua hau|oi |thanh long|dau tay|nho |bo$|qua bo|le |dao |man |vai |nhan |mit |sau rieng|chom chom|kiwi|thom|dua |chanh|quyt|luu|hong )' THEN '/foods/fruits.svg'
    WHEN public.unaccent(lower(name)) ~ '(rau |cai |bap cai|ca chua|ca rot|bi do|bi dao|bi xanh|bau |muop|dua chuot|dua leo|gia do|gia dau|hanh tay|nam |xa lach|sup lo|bong cai|dau bap|kho qua|muop dang|su hao|cu cai|mang |ca tim|ot chuong|salad|rau cu)' THEN '/foods/vegetables.svg'
    ELSE '/foods/vietnamese-dish.svg'
END
WHERE image_url IS NULL;
