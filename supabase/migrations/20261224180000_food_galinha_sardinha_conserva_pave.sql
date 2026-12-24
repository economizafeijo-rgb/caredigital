-- Novos alimentos: galinha picante, macarrão com sardinha, conserva de carne e pavê de biscoito (por 100 g).
-- Valores estimados a partir da receita; o catálogo do aplicativo usa os mesmos números.
insert into public.care_food_catalog (id,name,food_group,kcal,protein_g,carbs_g,fat_g,fiber_g,provenance,note,flags)
values
($q$galinha_picante$q$,$q$Galinha picante (ao molho com pimenta)$q$,$q$proteinas$q$,165,19,3,8.5,0.6,$q$Estimativa$q$,$q$Estimativa para galinha cozida em molho de tomate, cebola e pimenta, com pouco óleo. Com pele, a gordura e as calorias sobem. 1 porção ≈ 150 g.$q$,array[$q$gorduroso$q$,$q$picante$q$]::text[]),
($q$macarrao_sardinha$q$,$q$Macarrão com sardinha$q$,$q$cereais$q$,168,9.5,19,6,1.3,$q$Estimativa$q$,$q$Estimativa: cerca de 60% de macarrão cozido, 25% de sardinha em lata escorrida e 15% de molho de tomate. 1 prato ≈ 250 g.$q$,array[$q$acido$q$]::text[]),
($q$conserva_carne$q$,$q$Conserva de carne (carne bovina em lata)$q$,$q$proteinas$q$,250,27,0,15,0,$q$Estimativa$q$,$q$Estimativa a partir da carne bovina curada em lata do USDA. Varia com a marca: confira o rótulo. Muito sódio. 1 porção ≈ 80 g.$q$,array[$q$industrializado$q$,$q$gorduroso$q$]::text[]),
($q$pave_biscoito$q$,$q$Pavê de biscoito$q$,$q$cereais$q$,250,4,34,11,0.7,$q$Estimativa$q$,$q$Estimativa para pavê caseiro de creme de leite condensado, biscoito e chocolate; varia com a receita. 1 pedaço ≈ 120 g.$q$,array[$q$laticinio$q$,$q$gorduroso$q$]::text[])
on conflict (id) do update set name=excluded.name, food_group=excluded.food_group, kcal=excluded.kcal, protein_g=excluded.protein_g, carbs_g=excluded.carbs_g, fat_g=excluded.fat_g, fiber_g=excluded.fiber_g, provenance=excluded.provenance, note=excluded.note, flags=excluded.flags;
