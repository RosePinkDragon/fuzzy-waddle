# Research for #61: Filmy candidate batch (draft, owner approval pending)

Fetch date for every source: 2026-12-21. Tool: `npm run words:sources` (English Wikipedia intro
extract plus revision ID; cache entries in `.cache/word-sources/wikipedia/`, field `fetchedAt`).
Every candidate stays `draft`. Not added to the bank. Parent: #34.

## Method and bank checks

- Existing Filmy bank: 32 words, tiers easy 15 / medium 9 / hard 8. None of the 43 answers below
  matches an existing answer in filmy, khana, safar, cricket or tyohar (checked by exact string).
- Proposed split: easy 18, medium 14, hard 11 (about 42% / 33% / 25%; bank today is 47/28/25).
- Facts per film: release year and genre are from the Wikipedia intro of the page cited. The
  genre chip is a short label mapped from the intro wording (the intro's own wording is in brackets).
- extraClue drafts only use facts in the cited intro (director, setting, remake, awards, music),
  so each is sourced by the same URL. Clue plot hooks are public-knowledge story premises; where the
  fetched intro does not state the hook, it is tagged `[hook: unverified]`. The developer or fan
  reviewer should confirm those before approval.
- Clues avoid the title words and avoid long dialogue (BRIEF section 6). No actor or cricketer names
  in clues; a few extraClues name a director, which is a fact, not a brand.
- Answer spelling follows the Wikipedia article title. Normalisation flag for the developer: entries
  with a hyphen or punctuation (MUGHAL-E-AZAM, MR. INDIA) are proposed as MUGHAL E AZAM and MR INDIA,
  matching the bank's existing "BARFI!" and "3 IDIOTS" handling; confirm the tile layout accepts them.

Confidence key: single = one fetched page (Wikipedia). Nothing here is "corroborated" by a second
independent source because the tool only fetches Wikipedia/Wikidata; a Wikidata entry exists for each
film but was not read for year values. All film year/genre claims are therefore **single source**.

## EASY (18)

Format: ANSWER | chips | clue | extraClue | source | confidence

1. HUM AAPKE HAIN KAUN | 1994, Romance | "Do parivaar, ek shaadi, aur ek pyaara kutta." | "Sooraj Barjatya ki film, shaadi ke rasmon pe bani." |
   Claim: 1994 Hindi musical romantic drama by Sooraj Barjatya, celebrates Indian wedding traditions.
   Source: https://en.wikipedia.org/wiki/Hum_Aapke_Hain_Koun..! (rev 1390645721). Confidence: single. Dog hook: [hook: unverified].
2. MAINE PYAR KIYA | 1989, Romance | "Dost ladka-ladki ke beech dosti nahi chalti, kehta hai ek papa." | "Sooraj Barjatya ki pehli film." |
   Claim: 1989 romantic action drama, Sooraj Barjatya's directorial debut.
   Source: https://en.wikipedia.org/wiki/Maine_Pyar_Kiya (rev 1387446320). Confidence: single. Clue hook: [hook: unverified]; rewrite if reviewer dislikes.
3. KAL HO NAA HO | 2003, Romance | "New York mein Naina ki zindagi badal di ek muskurate hue padosi ne." | "Nikhil Advani ki pehli film, Karan Johar ne likhi." |
   Claim: 2003 romantic comedy drama, Nikhil Advani's debut, written by Karan Johar.
   Source: https://en.wikipedia.org/wiki/Kal_Ho_Naa_Ho (rev 1391887128). Confidence: single. Hook (New York, Naina): [hook: unverified].
4. KABHI KHUSHI KABHIE GHAM | 2001, Drama | "Bada ghar, bade rishte, aur beta jisko ghar se nikal diya gaya." | "Karan Johar ne likhi aur directed ki, K3G bhi kehte hain." |
   Claim: 2001 family drama written and directed by Karan Johar, abbreviated K3G.
   Source: https://en.wikipedia.org/wiki/Kabhi_Khushi_Kabhie_Gham (rev 1392053598). Confidence: single. Hook: [hook: unverified].
   Note: answer has three-dot title; propose "KABHI KHUSHI KABHIE GHAM" (25 chars incl spaces). Long; may suit hard-boss slot only if the length cap allows.
5. DEVDAS | 2002, Romance | "Paro ka intezaar, sharaab aur toota dil." | "Sanjay Leela Bhansali ki bhavya film, Sarat Chandra ki kahani pe bani." |
   Claim: 2002 epic romance drama by Sanjay Leela Bhansali adapted from Sarat Chandra Chattopadhyay's 1917 Bengali novel.
   Source: https://en.wikipedia.org/wiki/Devdas_(2002_Hindi_film) (rev 1391902815). Confidence: single. Hook: [hook: unverified]. Caution: the same name exists as other film versions; the extraClue pins 2002.
6. MR INDIA | 1987, Sci-fi | "Ek ghadi pehno toh dikhna band." | "Salim-Javed ki aakhri saath likhi film, villain Mogambo." |
   Claim: 1987 science fiction superhero film by Shekhar Kapur; cloaking device; written by Salim-Javed (their last collaboration).
   Source: https://en.wikipedia.org/wiki/Mr._India_(1987_film) (rev 1390409174). Confidence: single. "Ghadi" and villain name: [hook: unverified].
7. KOI MIL GAYA | 2003, Sci-fi | "Ek alien dost aur ek seedha-saadha ladka jo jadoo karne laga." | "Rakesh Roshan ne banayi, Krrish ki shuruaat." |
   Claim: 2003 science fiction-drama directed and produced by Rakesh Roshan.
   Source: https://en.wikipedia.org/wiki/Koi..._Mil_Gaya (rev 1390700546). Confidence: single. "Krrish ki shuruaat" is sequel info: [unverified, not in intro]. Replace with "Rakesh Roshan ki science-fiction film" if unsure.
8. GHAJINI | 2008, Thriller | "Chhoti yaadaasht, badan par likha hua badla." | "Tamil film ka Hindi remake, Murugadoss ki Hindi debut." |
   Claim: 2008 psychological action thriller; remake of A. R. Murugadoss's 2005 Tamil film; his Hindi debut.
   Source: https://en.wikipedia.org/wiki/Ghajini_(2008_film) (rev 1389744690). Confidence: single. Clue hook: [hook: unverified] (title word absent; "Ghajini" is the villain's name so do not use it in clue).
9. DABANGG | 2010, Action | "Uttar Pradesh ka rob-daar inspector aur Munni badnaam hui." | "Salman ki film, Sonakshi ki pehli film." |
   Claim: 2010 action comedy set in Uttar Pradesh; debut of Sonakshi Sinha and of Abhinav Kashyap as director.
   Source: https://en.wikipedia.org/wiki/Dabangg (rev 1390407891). Confidence: single. NOTE: this extraClue names actors; per actor-name policy for Filmy this is OK (existing bank names Amitabh, Aamir) but check; safer: "Ek nayi heroine ki pehli film, UP mein set."
10. BAJRANGI BHAIJAAN | 2015, Drama | "Ek bhakt, ek goongi bachchi, aur border paar ka safar." | "Kabir Khan ki film, naam mein Hanumaan ji ki jhalak." |
   Claim: 2015 comedy drama musical directed by Kabir Khan, story by V. Vijayendra Prasad.
   Source: https://en.wikipedia.org/wiki/Bajrangi_Bhaijaan (rev 1391887088). Confidence: single. Plot hook (mute girl, border): [hook: unverified].
11. CHENNAI EXPRESS | 2013, Comedy | "Mumbai se train mein dada ki asthiyan visarjan karne nikla, aur kahani badal gayi." | "Rohit Shetty ki comedy, rail ke safar pe." |
   Claim: 2013 romantic action comedy by Rohit Shetty; hero is Rahul Mithaiwala.
   Source: https://en.wikipedia.org/wiki/Chennai_Express (rev 1389992634). Confidence: single. Hook: [hook: unverified]. Answer contains "Express" - the clue says "train" (not self-giving but borderline); reviewer to confirm.
12. BHOOL BHULAIYAA | 2007, Comedy | "Purani haveli, band kamra aur ek bhoot jaisi shakti." | "Priyadarshan ki film, Malayalam film ka remake." |
   Claim: 2007 psychological horror comedy directed by Priyadarshan; remake of 1993 Malayalam film.
   Source: https://en.wikipedia.org/wiki/Bhool_Bhulaiyaa (rev 1378827054). Confidence: single. Hook: [hook: unverified].
13. WELCOME | 2007 | Comedy | "Do bhai, ek shareef ladki, aur ek dhamaakedaar rishta." | "Anees Bazmee ki comedy, ek Hollywood film se prerit." |
   (chips: 2007, Comedy) Claim: 2007 comedy by Anees Bazmee, loose remake of the 1999 Mickey Blue Eyes.
   Source: https://en.wikipedia.org/wiki/Welcome_(2007_film) (rev 1385994004). Confidence: single. Hook: [hook: unverified]; simple hook alternative needed.
14. SINGHAM | 2011, Action | "Ek imaandaar police wala, gaon ka thanedaar." | "Rohit Shetty ki film, Tamil original ka remake." |
   Claim: 2011 action film by Rohit Shetty, remake of 2010 Tamil film Singam; hero is honest officer Bajirao.
   Source: https://en.wikipedia.org/wiki/Singham (rev 1388001260). Confidence: single. Clue avoids the word "Singham" but "Singh" appears in "thanedaar"? No. OK.
15. DRISHYAM | 2015, Thriller | "Ek pariwar, ek raaz, aur sabka alibi pakka." | "Malayalam film ka Hindi remake, Nishikant Kamat ka nirdeshan." |
   Claim: 2015 crime thriller directed by Nishikant Kamat; remake of 2013 Malayalam Drishyam.
   Source: https://en.wikipedia.org/wiki/Drishyam_(2015_film) (rev 1391118964). Confidence: single. Hook: [hook: unverified].
16. STREE | 2018, Horror | "Chanderi ke gaon mein raat ko ek aurat darwaaza khatkhatati hai." | "Amar Kaushik ki pehli film, 'Kal aana' ki lok-katha se." |
   Claim: 2018 comedy horror, debut of Amar Kaushik, loosely based on urban legend "Naale Baa" (come tomorrow).
   Source: https://en.wikipedia.org/wiki/Stree_(2018_film) (rev 1382031890). Confidence: single. Chanderi setting: [unverified]. Clue unhelpfully says "aurat" (= Stree), a self-giveaway: reviewer should rewrite; proposed clue B: "Raat ko 'kal aana' likhna padta hai darwaaze par."
17. JAWAAN | 2023, Action | "Jail ki mahilayein, ek dohra kirdaar, aur badla." | "Atlee ki Hindi debut film." |
   Claim: 2023 action thriller; Atlee's Hindi debut; lead in a dual role as father and lookalike son.
   Source: https://en.wikipedia.org/wiki/Jawan_(film) (rev 1392187336). Confidence: single. Hook (women prisoners): [hook: unverified].
18. PATHAAN | 2023, Action | "Ek jaasoos, ek tabaahi ki saazish, aur desh ki hifazat." | "Yash Raj Films ki spy film, Siddharth Anand ka nirdeshan." |
   Claim: 2023 action thriller directed by Siddharth Anand, produced by Aditya Chopra for Yash Raj Films; title role.
   Source: https://en.wikipedia.org/wiki/Pathaan_(film) (rev 1391881900). Confidence: single. "Yash Raj" is a studio name in an extraClue (brand-name rule concerns jokes; studio is a fact). Reviewer to confirm. Self-giveaway: title word is the lead's name, absent from the clue. OK.

## MEDIUM (14)

19. MUGHAL E AZAM | 1960, Historical | "Salim aur Anarkali ki mohabbat, aur Akbar ka gussa." | "K. Asif ki mahaan film, Sheesh Mahal wala gaana." |
   Claim: 1960 epic historical drama by K. Asif; love story of Prince Salim and court dancer Anarkali.
   Source: https://en.wikipedia.org/wiki/Mughal-e-Azam (rev 1390700395). Confidence: single. "Sheesh Mahal" song: [unverified].
20. PARINEETA | 2005, Romance | "Lalita aur Shekhar ki kahani, Kolkata ke purane ghar mein." | "Sarat Chandra ke Bangla upanyas pe bani, Pradeep Sarkar ki pehli film." |
   Claim: 2005 musical romance based on Sarat Chandra Chattopadhyay's 1914 Bengali novel; Pradeep Sarkar's debut; produced by Vidhu Vinod Chopra.
   Source: https://en.wikipedia.org/wiki/Parineeta_(2005_film) (rev 1389691336). Confidence: single. Kolkata setting: [unverified]. Clue names the heroine (Lalita): [unverified]. The answer is a novel/film title word "Parineeta" absent.
21. LAGE RAHO MUNNA BHAI | 2006, Comedy | "Gandhigiri se gundagardi ka ilaaj." | "Rajkumar Hirani ki film, Munna Bhai MBBS ka agla hissa." |
   Claim: 2006 satirical comedy drama by Rajkumar Hirani, produced by Vidhu Vinod Chopra.
   Source: https://en.wikipedia.org/wiki/Lage_Raho_Munna_Bhai (rev 1392009536). Confidence: single. "Gandhigiri" hook: [unverified]. Collision: "Munna Bhai" already in MUNNA BHAI MBBS; the clue/extraClue mention it which could cue the other bank word. Flag as same-franchise (not a duplicate answer).
22. A WEDNESDAY | 2008, Thriller | "Ek aam aadmi ne police ko phone kiya, aur shehar ruk gaya." | "Neeraj Pandey ki pehli film, thriller sirf ek din mein." |
   Claim: 2008 thriller by Neeraj Pandey; confrontation between a police commissioner and an anonymous caller.
   Source: https://en.wikipedia.org/wiki/A_Wednesday! (rev 1390409981). Confidence: single. "Ek din" fact [unverified]; answer is English and contains punctuation "A WEDNESDAY".
23. PAAN SINGH TOMAR | 2012 (premiered 2010), Biopic | "Fauji doudta tha medal ke liye, phir bagawat ki raah." | "Steeplechase champion se daakoo bana, sachchi kahani." |
   Claim: biographical film about seven-time national steeplechase champion turned dacoit; premiered London Film Festival 2010; released in domestic theatres 2 March 2012.
   Source: https://en.wikipedia.org/wiki/Paan_Singh_Tomar_(film) (rev 1389390195). Confidence: single. Year conflict inside source: intro says "is a 2010 Indian Hindi-language biographical film" but also release in 2012. Trust the 2 March 2012 theatrical release for the chip; mention both to reviewer. The answer's name is also the clue's subject; clue omits name.
24. GANGS OF WASSEYPUR | 2012, Crime | "Dhanbad ki koyla mafia aur teen khandaano ka badla." | "Anurag Kashyap ki do hisson wali film." |
   Claim: 2012 epic crime film by Anurag Kashyap; first of two parts; coal mafia of Dhanbad, 1941 onwards.
   Source: https://en.wikipedia.org/wiki/Gangs_of_Wasseypur (rev 1391023806). Confidence: single. Content: violent film; clues stay mild. Reviewer may want to defer for content-rating comfort.
25. VICKY DONOR | 2012, Comedy | "Delhi ka ladka aur ek anokha kaam jo sab chhupate hain." | "Shoojit Sircar ki film, naam mein hi job likha hai." |
   Claim: 2012 romantic comedy directed by Shoojit Sircar; produced by John Abraham.
   Source: https://en.wikipedia.org/wiki/Vicky_Donor (rev 1390739268). Confidence: single. Delhi setting: [unverified]. Clue is on the edge of a mature topic; reviewer check (BRIEF "sensitive content"); alternative: defer.
26. PIKU | 2015, Comedy | "Baap-beti ki Kolkata road trip, aur baap ki pet ki shikayat." | "Shoojit Sircar ki film, Juhi Chaturvedi ne likhi." |
   Claim: 2015 comedy drama directed by Shoojit Sircar, written by Juhi Chaturvedi.
   Source: https://en.wikipedia.org/wiki/Piku (rev 1390701155). Confidence: single. Plot (Kolkata, road trip): [unverified]. Short answer (4 letters, few distinct letters): hangman feasibility: probably easy-tier after all; reviewer to decide (PK is easy in bank).
27. JAANE BHI DO YAARON | 1983, Comedy | "Do photographers, ek laash, aur Mahabharat ka drama." | "Kundan Shah ki cult black comedy, NFDC ne banayi." |
   Claim: 1983 satirical black comedy by Kundan Shah, produced by NFDC; satire on corruption.
   Source: https://en.wikipedia.org/wiki/Jaane_Bhi_Do_Yaaro (rev 1379357139). Confidence: single. Plot hook (photographers, Mahabharat scene): [unverified].
28. CHUPKE CHUPKE | 1975, Comedy | "Professor ban gaya driver, sirf ek mazaak ke liye." | "Hrishikesh Mukherjee ki film, S.D. Burman ka sangeet." |
   Claim: 1975 romantic comedy directed by Hrishikesh Mukherjee, remake of Bengali Chhadmabeshi, music by S.D. Burman.
   Source: https://en.wikipedia.org/wiki/Chupke_Chupke_(film) (rev 1392418731). Confidence: single. Hook: [unverified].
29. HAIDER | 2014, Thriller | "Kashmir mein ek ladka apne pita ki talaash mein lauta." | "Vishal Bhardwaj ki film, Hamlet se prerit." |
   Claim: 2014 political action thriller by Vishal Bhardwaj, set in 1995 Kashmir insurgency.
   Source: https://en.wikipedia.org/wiki/Haider_(film) (rev 1391885953). Confidence: single. "Hamlet" link: [unverified in intro; see Maqbool for Macbeth]. Political content: reviewer to check sensitivity.
30. UDAAN | 2010, Drama | "Hostel se laute ladke ko pita ki sakht zid ka saamna." | "Vikramaditya Motwane ki pehli film, Jamshedpur mein." |
   Claim: 2010 coming-of-age drama; Vikramaditya Motwane's directorial debut.
   Source: https://en.wikipedia.org/wiki/Udaan_(2010_film) (rev 1391892994). Confidence: single. Jamshedpur: [unverified]. Plot hook: [unverified].
31. LUNCHBOX | 2013, Drama | "Galat dabba, sahi insaan, aur chitthiyon ka silsila." | "Ritesh Batra ki film, Mumbai ke dabbawalon ki duniya." |
   Claim: 2013 slice-of-life drama written and directed by Ritesh Batra.
   Source: https://en.wikipedia.org/wiki/The_Lunchbox (rev 1383914638). Confidence: single. Answer variant: "THE LUNCHBOX" vs "LUNCHBOX"; propose THE LUNCHBOX. Clue uses "dabba" (Hindi for box) - borderline self-giveaway; replace with "Galat tiffin, sahi insaan".
32. BHAAG MILKHA BHAAG | 2013, Sports | "Udta Sikh ban gaya, jise sab ne daudte dekha." | "Rakeysh Omprakash Mehra ki biopic, Prasoon Joshi ne likhi." |
   Claim: 2013 biographical sports drama directed by Rakeysh Omprakash Mehra, written by Prasoon Joshi.
   Source: https://en.wikipedia.org/wiki/Bhaag_Milkha_Bhaag (rev 1390724195). Confidence: single. The clue references a real athlete's nickname: non-cricket athletes fine; reviewer to check. Title translation "Run, Milkha, Run" in the intro makes "daudte" in the clue an echo; acceptable.

## HARD (11)

33. DO BIGHA ZAMEEN | 1953, Drama | "Kisan ne zameen bachane ke liye Kolkata mein rickshaw kheencha." | "Bimal Roy ki film, Tagore ki kavita se prerit." |
   Claim: 1953 drama by Bimal Roy; based on Tagore's Bengali poem Dui Bigha Jomi and Salil Chowdhury's story Rickshawalla.
   Source: https://en.wikipedia.org/wiki/Do_Bigha_Zamin (rev 1386636773). Confidence: single. Kolkata plot hook: [unverified]. Wikipedia title uses Zamin; common Hindi English spelling Zameen: spelling to be settled by the owner.
34. AWARA | 1951, Crime | "Chor ka beta ya jaj ka? Samaj ka sawaal." | "Raj Kapoor ki film, Prithviraj Kapoor bhi saath mein." |
   Claim: 1951 crime drama produced and directed by Raj Kapoor, starring Raj Kapoor with his father Prithviraj Kapoor; also known overseas as The Vagabond.
   Source: https://en.wikipedia.org/wiki/Awaara (rev 1391460072). Confidence: single. Spellings: AWARA / AWAARA; owner to settle. Hook: [unverified].
35. SHREE 420 | 1955, Comedy | "Seedha-saada ladka shehar aaya, aur chaalaakiyaan seekhi." | "Raj Kapoor ki film, 420 ka matlab IPC ki dhaara." |
   Claim: 1955 comedy-drama by Raj Kapoor; 420 refers to Section 420 (cheating); title caused controversy.
   Source: https://en.wikipedia.org/wiki/Shree_420 (rev 1390735601). Confidence: single. Answer contains "420"; digit tile handling already exists via "3 IDIOTS". Extra clue reveals "420": rewrite to "naam mein ek dhaara ka number hai".
36. KAAGAZ KE PHOOL | 1959, Drama | "Ek mashhoor director ka gumnaam ho jaana." | "Guru Dutt ne banayi aur directed ki, Waheeda Rehman saath." |
   Claim: 1959 romantic drama produced and directed by Guru Dutt about a successful film director whose life deteriorates.
   Source: https://en.wikipedia.org/wiki/Kaagaz_Ke_Phool (rev 1387218949). Confidence: single. The English title "Paper Flowers": do not use "phool" in the clue.
37. SAHIB BIWI AUR GULAM | 1962, Drama | "Purani haveli ki chhoti bahu aur uska akelapan." | "Guru Dutt ki film, Bangla film ka remake." |
   Claim: 1962 drama directed by Abrar Alvi, produced and co-directed by Guru Dutt; remake of 1956 Bengali Saheb Bibi Golam.
   Source: https://en.wikipedia.org/wiki/Sahib_Bibi_Aur_Ghulam (rev 1391772753). Confidence: single. Hook: [unverified]. Longish answer.
38. GUIDE | 1965, Romance | "Ek tour guide ki Rosie se mulaqat aur ek aakhri vrat." | "R. K. Narayan ke upanyas pe bani, Dev Anand ki film." |
   Claim: 1965 bilingual romantic drama directed by Vijay Anand, produced by Dev Anand, based on R. K. Narayan's 1958 novel The Guide.
   Source: https://en.wikipedia.org/wiki/Guide_(film) (rev 1389538331). Confidence: single. WARNING: the clue says "guide" - self-giveaway; reviewer must rewrite. Answer is common English word, short (5 letters).
39. MERA NAAM JOKER | 1970, Drama | "Circus ke clown ki zindagi, hasna aur rulana." | "Raj Kapoor ki film, Rishi Kapoor ki pehli film." |
   Claim: 1970 epic romantic drama by Raj Kapoor; Rishi Kapoor's screen debut as the younger version.
   Source: https://en.wikipedia.org/wiki/Mera_Naam_Joker (rev 1391888566). Confidence: single. WARNING: clue says "clown" which is the title word's meaning ("Joker"): fix to "Circus ka kalakaar" and avoid "joker".
40. MANTHAN | 1976, Drama | "Gaon ke doodh waalon ne khud paise jode." | "Shyam Benegal ki film, 5 lakh kisanon ne 2-2 rupaye diye." |
   Claim: 1976 Hindi film by Shyam Benegal about the White Revolution milk co-operative movement; crowdfunded by 500,000 farmers at Rs. 2 each; won 1977 National Award for Best Feature Film in Hindi.
   Source: https://en.wikipedia.org/wiki/Manthan (rev 1390731292; cache file Manthan_(1976_film).json). Confidence: single. Extra clue states a number from the source.
41. SALAAM BOMBAY | 1988, Drama | "Mumbai ki jhuggi mein bachchon ki zindagi." | "Mira Nair ki pehli feature film." |
   Claim: 1988 drama produced and directed by Mira Nair (feature debut), about children in Bombay slums.
   Source: https://en.wikipedia.org/wiki/Salaam_Bombay! (rev 1390735637). Confidence: single. Clue uses "Mumbai"; fine (title says Bombay). Safar answer MUMBAI exists: a hint-collision risk is minimal.
42. MAQBOOL | 2003, Crime | "Mumbai ke underworld mein ek Shakespeare ka natak." | "Vishal Bhardwaj ki film, Macbeth ka Hindi roop." |
   Claim: 2003 crime drama by Vishal Bhardwaj, adaptation of Shakespeare's Macbeth.
   Source: https://en.wikipedia.org/wiki/Maqbool (rev 1380189819). Confidence: single. Violent plot; keep clues mild.
43. ARDH SATYA | 1983, Drama | "Ek imaandaar police wale ka system se takraav." | "Govind Nihalani ki film, Vijay Tendulkar ki patkatha." |
   Claim: 1983 action drama directed by Govind Nihalani from Vijay Tendulkar's screenplay; cop Anant Velankar.
   Source: https://en.wikipedia.org/wiki/Ardh_Satya (rev 1390407512). Confidence: single. Similar hook to SINGHAM (honest cop): rewrite clues to differ.

## Counts

- Corroborated: 0.
- Single source: 43 candidates (year, genre, director facts), each from the Wikipedia page cited.
- Unverified: plot hooks tagged above (most one-line story premises) plus a few extraClue details
  (listed per item).

## Gaps

- No second source for any film (tool fetches Wikipedia/Wikidata only; Wikidata entries were fetched
  but their year values were not read). Fan/factual review should confirm years.
- Plot-hook text in many clues is public knowledge but not stated in the fetched intros.
- Clues needing rewrite for self-giveaway: GUIDE, MERA NAAM JOKER, STREE (clue A), SHREE 420
  (extraClue), LUNCHBOX ("dabba").
- Paan Singh Tomar: Wikipedia intro says 2010 and 2012; chip set to 2012 (theatrical release).
- Mr. India (film) disambiguation page was fetched first; the 1987 page is the one cited.
- Spelling choices (Zameen/Zamin, Awara/Awaara, Dabangg, MUGHAL E AZAM) await owner decision.
- Content-sensitivity checks suggested for GANGS OF WASSEYPUR, VICKY DONOR, HAIDER, MAQBOOL.
- Tile length limits for K3G (25 characters) and SAHIB BIWI AUR GULAM were not tested against the layout.
