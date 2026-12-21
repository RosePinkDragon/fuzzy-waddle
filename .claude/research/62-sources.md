# Research for #62: Khana candidate batch (draft, owner approval pending)

Fetch date for every source: 2026-12-21. Tool: `npm run words:sources` (English Wikipedia intro
extract plus revision ID; cache entries in `.cache/word-sources/wikipedia/`, field `fetchedAt`).
All candidates stay `draft`, outside the bank. Parent: #34.

## Method and bank checks

- Existing Khana: 31 words (easy 14 / medium 10 / hard 7). None of the 40 answers below equals an
  answer in khana, filmy, safar, cricket or tyohar (exact-string check). Words that overlap in
  meaning only: KHEER vs existing none; KULCHA vs KACHORI/CHOLE BHATURE (different breads, kept);
  DAL BATI vs LITTI CHOKHA (both Bihar/Rajasthan baked wheat balls with a side; different dishes,
  but a fan reviewer may call them close, so DAL BATI is the first to drop if wanted).
- Proposed split: easy 15, medium 14, hard 11 (37% / 35% / 28%; bank today 45 / 32 / 23).
- Dropped as fake variants or unsafe: MASALA DOSA, PANEER DOSA (variants of DOSA), PESARATTU
  (Wikipedia: "a variety of dosa"), PAYASAM (same page as KHEER, listed as a synonym), ZARDA
  (Wikipedia page is a disambiguation and the notable sense is flavoured tobacco), KHANDVI (the
  Wikipedia title is a village), PATRA (page is Patrode, a Tulu/Karnataka dish; Gujarati patra
  differs), VINDALOO (pork-linked, skipped as sensitive).
- Facts: region/type chips are taken from the intro of the page cited. extraClue drafts use only
  facts in the same intro (so the same URL covers them); clue hooks are everyday knowledge and are
  tagged [hook: unverified] where the intro does not state them. Nothing is corroborated by a
  second independent source (the tool fetches Wikipedia/Wikidata only), so all facts are
  **single source**. Wikidata items were fetched for some but not read for values.
- Clues avoid the answer words. Chips are shown only on Easy rules/after; chip text is a short label.
- Non-veg candidates (ROGAN JOSH, HALEEM, TANDOORI CHICKEN, SEEKH KEBAB) are food facts only; the
  owner may skip them if the category wants to stay mixed. No beef/pork answers proposed.
- Spelling: follows the Wikipedia title/lead spelling. Aliases the bank might accept: see per-row.
  Spaces only, no hyphens or punctuation.
- Phone/spoiler: 5-letter answers (UPMA, PETHA, PUTTU, NAAN, AVIAL is 5) are short; the bank's
  feasibility rules favour hard words with more distinct letters. PUTTU (4 distinct) and PETHA are
  therefore proposed medium-to-hard only with a good extraClue; consider NAAN and UPMA as easy only.

Row format: ANSWER | tier | chips | clue | extraClue | source (rev) | confidence

## EASY (15)

1. ALOO PARATHA | easy | Breakfast, North India | "Subah ki garam roti jisme aloo bhara hota hai. Makkhan upar se." | "Ghee se bani layered flatbread." |
   Claim: paratha is a flatbread, wheat dough folded and rolled with ghee into layers. Alias: ALOO KA PARATHA.
   Source: https://en.wikipedia.org/wiki/Paratha (rev 1391555428). Single. Note: page is generic Paratha; the aloo stuffing is [hook: unverified]. Giveaway: "aloo" is in the answer, so the clue must not say it; rewrite clue: "Subah ki garam roti, andar masaledar bharwan. Makkhan upar se."
2. UPMA | easy | Breakfast, South India | "Suji ka garam nashta, upar se rai aur curry patta ka tadka." | "Rawa ko bhoonkar banta hai, thick porridge jaisa." |
   Claim: thick porridge of dry-roasted semolina or coarse rice flour, from southern India. Source: https://en.wikipedia.org/wiki/Upma (rev 1388400042). Single.
3. LASSI | easy | Drink, Punjab | "Dahi ka thanda glass, upar malai. Garmi ka dost." | "Dahi se bana drink, mithaa ya namkeen." |
   Claim: yogurt-based drink, smoothie-like. Source: https://en.wikipedia.org/wiki/Lassi (rev 1378554446). Single. Punjab chip is [hook: unverified] (not in the intro extract).
4. RASMALAI | easy | Sweet, Bengal | "Doodh mein tairte hue narm gole, ilaichi ki khushboo." | "Bengal se aayi mithai, Kolkata mein roshmalai kehte hain." |
   Claim: dessert originated in Bengal; called roshmalai in Bengali, ras malai in Hindi. Alias: RAS MALAI (answer spelling RASMALAI; accept both if bank supports). Source: https://en.wikipedia.org/wiki/Ras_malai (rev 1386847754). Single.
5. LADDU | easy | Sweet, All India | "Gol mithai, pooja ke baad prasad mein milti hai." | "Chashni ya gud se bandha hua gola." |
   Claim: spherical sweet from sugar syrup or jaggery, served at celebrations and religious events. Alias: LADOO. Source: https://en.wikipedia.org/wiki/Laddu (rev 1388021104). Single. Note: generic family (besan, motichoor); one entry only, do not add variant laddus.
6. KHEER | easy | Sweet, All India | "Doodh, chawal aur chini ki meethi katori. Tyohar ka classic." | "Rice pudding, ilaichi aur meve ke saath." |
   Claim: rice pudding from milk, sugar or jaggery and rice. Source: https://en.wikipedia.org/wiki/Kheer (rev 1390002049). Single. Giveaway: none. Alias: PAYASAM (not a separate answer).
7. GAJAR HALWA | easy | Sweet, Winter | "Sardiyon ki lal meethi, kaddukas ki hui sabzi se banti hai." | "Doodh, ghee aur ilaichi mein pakta hai." |
   Claim: grated carrots cooked in water/milk, sugar, cardamom and ghee; a type of halva. Alias: GAJAR KA HALWA (title); answer GAJAR HALWA is shorter, confirm with owner. Source: https://en.wikipedia.org/wiki/Gajar_ka_halwa (rev 1387766704). Single. Giveaway: "gajar" must not be in clue (it is not).
8. PAKORA | easy | Snack, Monsoon | "Baarish aur chai ke saath sabse pehle yaad aane wali tali cheez." | "Besan mein lipti sabziyan, tel mein tali hui." |
   Claim: fritter from the Indian subcontinent; vegetables coated in seasoned gram flour. Alias: PAKODA. Source: https://en.wikipedia.org/wiki/Pakora (rev 1390306187). Single.
9. PALAK PANEER | easy | Main course, North India | "Hari gravy mein safed cubes. Dhaba wala favourite." | "Palak ki puree mein paneer ke tukde." |
   Claim: paneer (or chhena) in a thick paste of puréed spinach. Source: https://en.wikipedia.org/wiki/Palak_paneer (rev 1391407759). Single. Giveaway: "hari" fine; do not say palak.
10. TANDOORI CHICKEN | easy | Non-veg, Punjab | "Lal rang ki marinated roast, mitti ke oven mein pakti hai." | "Dahi aur masale mein marinate karke tandoor mein bhuna." |
   Claim: chicken marinated in yogurt and spices, roasted in a tandoor. Source: https://en.wikipedia.org/wiki/Tandoori_chicken (rev 1392108148). Single. Punjab chip is [hook: unverified]. Overlap check: BUTTER CHICKEN exists; distinct dish.
11. SAMBAR | easy | South India, Lentil | "Idli aur dosa ka sabse bada saathi, khatta aur masaledar." | "Toor dal aur imli ke paani wali sabzi." |
   Claim: lentil-based vegetable stew with pigeon peas and tamarind broth; South Indian origin. Alias: SAMBHAR. Source: https://en.wikipedia.org/wiki/Sambar_(dish) (rev 1390306217). Single. Giveaway: IDLI/DOSA are existing answers named in clue; avoid naming them in clue (spoils cross-word logic). Rewrite: "Thali ka khatta masaledar saathi. Rice ya vada ke saath."
12. NAAN | easy | Bread, Tandoor | "Butter lagakar paros do, garam aur phoola hua." | "Tandoor mein pakne wali soft roti." |
   Claim: leavened, oven-baked or tawa-fried flatbread, can be baked in a tandoor, fluffy with golden spots. Source: https://en.wikipedia.org/wiki/Naan (rev 1387346323). Single. Risk: 4 letters; short-answer feasibility, consider replacing with ROTI-family only if owner wants.
13. KADHI | easy | North India, Curry | "Dahi aur besan ki khatti-meethi gravy, chawal ke saath." | "Pakode kabhi kabhi andar tairte hain." |
   Claim: yogurt-based dish from Rajasthan, simmered with besan and spices; sometimes with pakoras. Alias: KARHI. Source: https://en.wikipedia.org/wiki/Kadhi (rev 1382598790). Single. Giveaway risk: extraClue mentions pakode (a candidate answer); fine, but not both in the same run ideally.
14. DAHI VADA | easy | Chaat, Cool snack | "Thande dahi mein doobe hue narm gole, upar imli ki chutney." | "Urad ke tale hue vade, dahi mein bhige." |
   Claim: chaat of fried lentil balls soaked in thick curd. Alias: DAHI BHALLA, DAHI BADA. Source: https://en.wikipedia.org/wiki/Dahi_vada (rev 1387992229). Single. Overlap check: VADA PAV exists; distinct dish (shares "vada" word, flag).
15. MASALA CHAI | easy | Drink, All India | "Subah ki pehli garam pyali, adrak aur ilaichi wali." | "Dudh, patti aur masale ek saath ubalte hain." |
   Claim: beverage from India made from black tea brewed with herbs and spices in milk and water. Alias: CHAI (answer CHAI is 4 letters; keep MASALA CHAI). Source: https://en.wikipedia.org/wiki/Masala_chai (rev 1390306182). Single. Giveaway: do not use "chai" in clue (the clue uses "pyali").

## MEDIUM (14)

16. SANDESH | medium | Sweet, Bengal | "Bengal ki narm mithai, chhena aur chini se bani." | "Kolkata mein pooja ke samay khoob milti hai." |
   Claim: Bengali dessert from milk and sugar, sometimes chhena or paneer. Source: https://en.wikipedia.org/wiki/Sandesh_(confectionery) (rev 1391106108). Single. extraClue pooja hook [hook: unverified].
17. KATHI ROLL | medium | Street food, Kolkata | "Kolkata ki galiyon se aaya, paratha mein lipta hua." | "Seekh pe bhuna kabab, roomali ya paratha mein." |
   Claim: street food from Kolkata, skewer-roasted kebab wrapped in paratha. Alias: KATI ROLL. Source: https://en.wikipedia.org/wiki/Kathi_roll (rev 1385301977). Single. Giveaway: "roll" not used in clue (it says "lipta").
18. ROGAN JOSH | medium | Non-veg, Kashmir | "Kashmir ka lal masaledar gosht, wazwan ki jaan." | "Lamb ki gravy, Kashmiri mirch ka rang." |
   Claim: aromatic curried meat dish from the Kashmir Valley, one of the main dishes of wazwan. Alias: ROGHAN JOSH. Source: https://en.wikipedia.org/wiki/Rogan_josh (rev 1391407970). Single. Lamb/mirch detail [hook: unverified].
19. BHEL PURI | medium | Chaat, Street food | "Beach pe chalte hue khaya jaata hai, murmura aur chatpati chutney." | "Puffed rice, sev aur imli ki chutney." |
   Claim: savoury snack/chaat of puffed rice, crunchy puris, sev, potato, onion, chutney. Alias: BHELPURI. Source: https://en.wikipedia.org/wiki/Bhel_puri (rev 1391404518). Single. Giveaway: "bhel" absent; ok. Pani puri is an existing answer: not named in clue.
20. DABELI | medium | Snack, Kutch | "Kutch ki pav jaisi cheez, masale aur anaar ke saath." | "Mandvi se aayi, mooongphali aur sev ki crunch." |
   Claim: snack from Mandvi in Kutch, Gujarat; spiced potatoes mixture. Alias: KUTCHI DABELI. Source: https://en.wikipedia.org/wiki/Dabeli (rev 1383142117). Single. Peanut/pomegranate details [hook: unverified]. Overlap: VADA PAV exists; distinct. Rewrite clue to avoid "pav" (PAV BHAJI exists as answer): "Kutch ka masaledar bun, andar aloo masala aur anaar."
21. SARSON DA SAAG | medium | Punjab, Winter | "Sardiyon ki hari sabzi, makke ki roti ke saath." | "Sarson ke patte pakaye gaye masale ke saath." |
   Claim: dish of mustard greens cooked with spices; well known across the region. Alias: SARSON KA SAAG. Source: https://en.wikipedia.org/wiki/Sarson_ka_saag (rev 1392513520). Single. Punjab and makke ki roti are [hook: unverified]. Giveaway: clue says "sabzi", not the answer words; extraClue "sarson" is in the answer, so rewrite: "Hare patton ki gravy, sardiyon ka Punjabi combo."
22. THEPLA | medium | Gujarat, Flatbread | "Safar ka saathi, kai din tak kharab nahi hota." | "Methi ya masale wali Gujarati roti." |
   Claim: soft Gujarati flatbread, common among Jain community, served at breakfast, snack or meal. Source: https://en.wikipedia.org/wiki/Thepla (rev 1374901678). Single. Shelf-life hook [hook: unverified]. Methi detail [hook: unverified].
23. RABRI | medium | Sweet, North India | "Doodh ko ghanta bhar ubaalo, parte aur ilaichi ke saath." | "Jalebi ke saath khaane wali malai jaisi meethi." |
   Claim: sweet condensed-milk-based dish, boiling milk on low heat for a long time. Alias: RABDI. Source: https://en.wikipedia.org/wiki/Rabri (rev 1389664306). Single. Giveaway: extraClue names JALEBI (existing answer); rewrite: "Gaadha doodh, kesar aur meve ke saath."
24. PETHA | medium | Sweet, Agra | "Safed kaanch jaisi mithai, kaddu jaisi sabzi se." | "Ash gourd ka translucent candy." |
   Claim: translucent soft candy from ash gourd or white pumpkin. Source: https://en.wikipedia.org/wiki/Petha (rev 1387738045). Single. Agra chip is [hook: unverified] (not in intro extract). Short word (5 letters, 5 distinct).
25. KHAKHRA | medium | Gujarat, Snack | "Patli, kadak, chai ke saath crunchy Gujarati snack." | "Atta ki roti ko sekkar banate hain." |
   Claim: thin crisp flatbread from western India, tied to Gujarati and Jain cuisines, from whole-wheat flour dough. Alias: KHAKRA. Source: https://en.wikipedia.org/wiki/Khakhra (rev 1358637691). Single.
26. BAINGAN BHARTA | medium | Sabzi, Punjab | "Aag pe bhuna hua, mash kiya hua, smoky sabzi." | "Brinjal ko jalakar tamatar, pyaaz ke saath." |
   Claim: dish of mashed or minced grilled brinjal with tomato, onion and spices. Alias: BAIGAN BHARTA. Source: https://en.wikipedia.org/wiki/Baingan_bharta (rev 1390306149). Single. Giveaway: do not say "baingan" (clue uses "sabzi").
27. DAL BATI | medium | Rajasthan, Main course | "Marwari thali ka sabse bhaari jodi, ghee mein bhigi." | "Dal aur kadak gehu ki golaiyan." |
   Claim: Indian dish of dal and bati (hard wheat rolls), popular in Rajasthan and MP. Alias: DAL BAATI, DAL BATI CHURMA (full thali name, not on English Wikipedia). Source: https://en.wikipedia.org/wiki/Dal_bati (rev 1357392696). Single. Overlap with LITTI CHOKHA flagged above. Churma hook [hook: unverified].
28. HALEEM | medium | Non-veg, Hyderabad | "Ramzan ka khaas, ghanta bhar ghotte hue meat aur daal." | "Gehun, dal aur gosht ka stew." |
   Claim: stew widely eaten in West, Central and South Asia; wheat or barley, dal, meat, spices; slow-cooked. Alias: HALIM. Source: https://en.wikipedia.org/wiki/Haleem (rev 1383036985). Single. Hyderabad and Ramzan are [hook: unverified]. Dish varies by region.
29. SHAHI TUKDA | medium | Sweet, Mughal | "Shaahi daawat ka dessert, fried bread doodh mein." | "Mughal daur mein dobara jaanch hui rabri wali meethi." |
   Claim: bread pudding from the Mughal era in 1600s; literal meaning "royal piece/bite". Alias: SHAHI TUKRA. Source: https://en.wikipedia.org/wiki/Shahi_tukra (rev 1375479758). Single. Rewrite extraClue to avoid naming rabri: "Mughal rasoi se aayi, 'royal tukda' ka matlab."

## HARD (11)

30. CHHENA PODA | hard | Odisha, Sweet | "Odisha ki jali hui mithai, upar se kaali par andar se narm." | "Chhena, chini aur suji ko ghanton tak bake karte hain." |
   Claim: cheese dessert from Odisha; literally "burnt cheese" in Odia; chhena, sugar, semolina, baked for hours. Source: https://en.wikipedia.org/wiki/Chhena_poda (rev 1379827695). Single. Giveaway: do not use "chhena"/"poda" in clue.
31. BISI BELE BATH | hard | Karnataka, Rice | "Mysore ke mahal ki daal-chawal wali thali, bahut garam." | "Kannada mein 'garam dal chawal' ka matlab." |
   Claim: spicy rice-based dish from Karnataka, said to have originated in the Mysore Palace; Kannada lit. "hot lentil [boiled] rice". Alias: BISI BELE BHATH (page title Bisi Bele Bhat). Source: https://en.wikipedia.org/wiki/Bisi_Bele_Bhat (rev 1370148718). Single. Spelling choice: use BISI BELE BHATH or BATH; confirm with owner. MYSORE PAK exists (Mysore in clue is fine but could hint across words).
32. AVIAL | hard | Kerala, Veg | "Sabziyon ki mili-juli thali, nariyal tel ki khushboo." | "Kerala ki thali ka haqdaar, nariyal aur dahi ki gravy." |
   Claim: thick stew of usually 13 vegetables and coconut, seasoned with coconut oil and curry leaves; southern India; essential to the main meal. Alias: AVIYAL. Source: https://en.wikipedia.org/wiki/Avial (rev 1391697039). Single. Curd detail [hook: unverified]. Short (5 letters, 4 distinct): feasibility check needed.
33. SHUKTO | hard | Bengal, Veg | "Bengali thali ki shuruaat, halki kadvi sabzi." | "Karela aur dher saari sabziyon ka mel." |
   Claim: popular Bengali vegetable dish, slightly bitter, served with rice. Source: https://en.wikipedia.org/wiki/Shukto (rev 1357714164). Single. Karela detail [hook: unverified]. Alias: SUKTO. Low national familiarity (hard fits).
34. PUTTU | hard | Kerala, Breakfast | "Bhaap mein pakne wala cylindrical nashta, nariyal ke saath." | "Chawal ya ragi ka aata, kadala curry ke saath." |
   Claim: dish native to Kerala and Tamil Nadu (also Sri Lanka); Malayalam/Tamil lit. "portioned". Source: https://en.wikipedia.org/wiki/Puttu (rev 1391697344). Single. Alias: PITTU. Short (5 letters, 4 distinct); borderline feasibility.
35. DUM ALOO | hard | Kashmir, Aloo | "Dum pe pakne wale chhote aloo, gaadhi lal gravy." | "Kashmiri aur Bengali dono ke apne versions." |
   Claim: dish with many spellings and regional names (Kashmiri dum olav, Bengali aloor dom, Odia aloo dum). Source: https://en.wikipedia.org/wiki/Dum_aloo (rev 1391407252). Single. Collision: "DUM" overlaps BIRYANI extraClue (dum pe pakti hai); clue should avoid "dum". Rewrite: "Chhote aloo ki gaadhi lal gravy, naan ke saath."
36. GHEVAR | hard | Rajasthan, Sweet | "Rakhi aur Teej ke aas-paas ki jaali wali mithai." | "Chashni mein bhigi, shahad ke chhatte jaisi." |
   Claim: disc-shaped Rajasthani sweet, honeycomb-like texture, from ghee, maida and sugar syrup; associated with Shraavana, Teej, Raksha Bandhan. Alias: GHEWAR. Source: https://en.wikipedia.org/wiki/Ghevar (rev 1361075412). Single. Giveaway: clue names tyohar words (TEEJ/RAKSHA BANDHAN are existing Tyohar answers); rewrite to "Sawan ki jaali wali mithai."
37. SOHAN HALWA | hard | Sweet, Dry fruits | "Kadak par pighalne wali, kesar aur meve se bhari mithai." | "Doodh, cheeni aur cornflour ko ghee mein pakate hain." |
   Claim: dense sweet halwa of water, sugar, milk, cornflour, flavoured with saffron. Source: https://en.wikipedia.org/wiki/Sohan_halwa (rev 1376815596). Single. Familiarity: moderate; Pakistani/Indian disputed identity, regional chip omitted (page does not say it is Indian-only).
38. SEEKH KEBAB | hard | Non-veg, Grill | "Lambi seekh par bhuna hua, mangal pe pakne wala." | "Qeema aur masale, lamb ya chicken." |
   Claim: kebab from the Indian subcontinent of spiced minced meat on skewers, grilled on mangal or tandoor. Alias: SEEKH KABAB. Source: https://en.wikipedia.org/wiki/Seekh_kebab (rev 1376329486). Single. Giveaway: clue says "seekh", rewrite: "Lambi sheekh par bhuna hua qeema, mangal pe pakne wala." still gives the word; better: "Qeema ko lambi iron rod pe lapetkar bhoona jaata hai." Hardness note: familiar actually; consider medium. Overlap: GALOUTI KEBAB exists (shares KEBAB).
39. MISHTI DOI | hard | Bengal, Sweet | "Mitti ke bartan mein jama hua meetha dahi, Bengal ka." | "Doodh aur chini se jama dahi." |
   Claim: fermented sweet curd from Bengal, popular in Bangladesh, West Bengal, Tripura, Barak Valley; transl. "sweet curd". Alias: MISHTI DOHI. Source: https://en.wikipedia.org/wiki/Mishti_doi (rev 1391225352). Single. Earthen pot detail [hook: unverified]. Giveaway: translation "sweet curd" must not be in clue.
40. KULCHA | hard | Punjab, Bread | "Amritsar ka stuffed tandoori bread, chole ke saath." | "Maida se bani, mitti ke matke mein jama hui roti." |
   Claim: Indian flatbread of refined wheat flour, fermented in earthen pots, baked in a tandoor; term from Persian for disc-shaped loaf. Source: https://en.wikipedia.org/wiki/Kulcha (rev 1382182950). Single. Overlap: CHOLE BHATURE exists (chole named in clue, rewrite without chole). Suggest medium; Amritsar hook [hook: unverified].

## Could not verify or dropped

- DAL BAATI CHURMA, KAKORI KEBAB, MACHER JHOL: no English Wikipedia page by those titles (Kakori redirects to the generic Kebab page). Not proposed; **unverified**. A different source (a regional government tourism page) would be needed.
- Regional chips marked [hook: unverified] for LASSI, TANDOORI CHICKEN, PETHA, HALEEM, KULCHA and others come from general knowledge, not the fetched intros.
- Familiarity and tier are agent judgement; need fan sign-off (issue #62 acceptance).

## Gaps

- Single source only (Wikipedia). No government or tourism second source was fetched.
- Intro-only extracts: ingredient and region details beyond the intro are [hook: unverified].
- Exact transliteration spelling per final answer to be confirmed with owner (BISI BELE BATH/BHATH, GAJAR HALWA vs GAJAR KA HALWA, RASMALAI vs RAS MALAI).
- No simulation of boss demand or draw horizons was done here (belongs to the report side of #62).
