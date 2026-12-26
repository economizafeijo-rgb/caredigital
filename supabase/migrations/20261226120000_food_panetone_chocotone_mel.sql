-- Novos alimentos: panetone, chocotone e mel (por 100 g). O catálogo do aplicativo usa os mesmos números.
insert into public.care_food_catalog (id,name,food_group,kcal,protein_g,carbs_g,fat_g,fiber_g,provenance,note,flags)
values
($q$panetone$q$,$q$Panetone (frutas cristalizadas)$q$,$q$cereais$q$,329,6.6,47.4,11.8,2.6,$q$Rótulo$q$,$q$Rótulo do panetone clássico Bauducco (USDA FoodData Central). Varia com a marca e o recheio: confira a embalagem. 1 fatia ≈ 80 g.$q$,array[$q$industrializado$q$]::text[]),
($q$chocotone$q$,$q$Chocotone (panetone com gotas de chocolate)$q$,$q$cereais$q$,410,7.2,50.6,19.3,2.4,$q$Rótulo$q$,$q$Rótulo do panetone de chocolate Bauducco (USDA FoodData Central). Varia com a marca e o recheio: confira a embalagem. 1 fatia ≈ 80 g.$q$,array[$q$industrializado$q$,$q$laticinio$q$,$q$gorduroso$q$]::text[]),
($q$mel$q$,$q$Mel de abelha$q$,$q$cereais$q$,309,0,84,0,0,$q$TACO$q$,$q$Conta como açúcar livre, igual ao açúcar comum. 1 colher de sopa ≈ 20 g. Não dê mel a bebês com menos de 1 ano.$q$,array[]::text[])
on conflict (id) do update set name=excluded.name, food_group=excluded.food_group, kcal=excluded.kcal, protein_g=excluded.protein_g, carbs_g=excluded.carbs_g, fat_g=excluded.fat_g, fiber_g=excluded.fiber_g, provenance=excluded.provenance, note=excluded.note, flags=excluded.flags;
