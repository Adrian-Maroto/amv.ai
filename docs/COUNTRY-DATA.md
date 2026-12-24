# Country data: what each country really has

Written by `node scripts/country-report.mjs` from `data/countries/` (data of 2026-12-07).
A service is an organisation Wikidata files under that country, with an official
website, not closed, ranked by how many Wikipedia editions cover it. Tasks and Crew
jobs are what the page builds from those services, counted by the page's own code.
Nothing is padded: a country with few entries on Wikidata shows few.

- Countries: **105**. Services: **109574**. Tasks: **10765**. Crew jobs, added up country by country: **1700568**.
- Distinct Crew jobs across all countries - what "See all jobs" holds, a service listed in several countries counted once: **1002731**.
- 500 or more services (Integrations): **104** countries. 200 or more: **104**. Under 200: **1**.
- Tasks are the everyday tasks, each once and naming no company (since Nov 28), so a country has about a hundred: **102** countries have 100 or more. 500 or more Crew jobs: **105** countries.

| Country | Services | Tasks | Crew jobs | Kinds |
|---|---:|---:|---:|---:|
| United Kingdom (GB) | 1808 | 103 | 25416 | 45 |
| Germany (DE) | 1765 | 103 | 24845 | 45 |
| Canada (CA) | 1696 | 103 | 24173 | 45 |
| United States (US) | 1695 | 103 | 22083 | 44 |
| Australia (AU) | 1639 | 103 | 23564 | 45 |
| France (FR) | 1636 | 103 | 23671 | 45 |
| Netherlands (NL) | 1624 | 103 | 22714 | 45 |
| Italy (IT) | 1614 | 103 | 23526 | 45 |
| Spain (ES) | 1604 | 103 | 23472 | 45 |
| Japan (JP) | 1545 | 103 | 21114 | 45 |
| Switzerland (CH) | 1497 | 103 | 22251 | 44 |
| Belgium (BE) | 1436 | 103 | 21941 | 43 |
| Sweden (SE) | 1433 | 103 | 21727 | 43 |
| Austria (AT) | 1424 | 103 | 21329 | 44 |
| Denmark (DK) | 1416 | 103 | 21616 | 42 |
| Russia (RU) | 1401 | 103 | 19156 | 44 |
| New Zealand (NZ) | 1381 | 103 | 20727 | 43 |
| Ireland (IE) | 1354 | 103 | 20976 | 43 |
| Mexico (MX) | 1323 | 103 | 19645 | 44 |
| India (IN) | 1322 | 103 | 19201 | 43 |
| Israel (IL) | 1319 | 103 | 19813 | 43 |
| Poland (PL) | 1307 | 103 | 17317 | 42 |
| China (CN) | 1303 | 103 | 18525 | 43 |
| Norway (NO) | 1302 | 103 | 18252 | 44 |
| Ukraine (UA) | 1290 | 103 | 19077 | 44 |
| Brazil (BR) | 1286 | 103 | 18253 | 44 |
| Finland (FI) | 1281 | 103 | 20139 | 44 |
| Czechia (CZ) | 1262 | 103 | 18462 | 43 |
| South Korea (KR) | 1253 | 103 | 18619 | 44 |
| Nigeria (NG) | 1253 | 103 | 18132 | 41 |
| Türkiye (TR) | 1225 | 103 | 16907 | 42 |
| Singapore (SG) | 1200 | 103 | 19349 | 42 |
| Argentina (AR) | 1182 | 103 | 17903 | 44 |
| Portugal (PT) | 1137 | 103 | 16547 | 41 |
| Indonesia (ID) | 1117 | 103 | 15319 | 42 |
| Ghana (GH) | 1106 | 103 | 17165 | 38 |
| Greece (GR) | 1105 | 103 | 16681 | 42 |
| Romania (RO) | 1099 | 103 | 16153 | 42 |
| South Africa (ZA) | 1080 | 103 | 16131 | 44 |
| Taiwan (TW) | 1076 | 103 | 15508 | 42 |
| United Arab Emirates (AE) | 1066 | 103 | 17618 | 38 |
| Egypt (EG) | 1032 | 103 | 16192 | 39 |
| Philippines (PH) | 1032 | 103 | 16147 | 42 |
| Uganda (UG) | 1030 | 103 | 17184 | 41 |
| Malaysia (MY) | 1022 | 103 | 16427 | 39 |
| Morocco (MA) | 1021 | 103 | 17670 | 40 |
| Estonia (EE) | 999 | 103 | 15489 | 41 |
| Hungary (HU) | 992 | 103 | 14806 | 43 |
| Chile (CL) | 987 | 103 | 14924 | 41 |
| Colombia (CO) | 983 | 103 | 14671 | 41 |
| Bulgaria (BG) | 970 | 103 | 15008 | 42 |
| Croatia (HR) | 963 | 103 | 14986 | 41 |
| Namibia (NA) | 961 | 103 | 16417 | 39 |
| Saudi Arabia (SA) | 955 | 103 | 15963 | 38 |
| Georgia (GE) | 953 | 103 | 15994 | 40 |
| Tunisia (TN) | 952 | 103 | 15624 | 38 |
| Botswana (BW) | 943 | 103 | 15966 | 34 |
| Hong Kong (HK) | 941 | 103 | 14409 | 39 |
| Kenya (KE) | 930 | 103 | 15240 | 37 |
| Armenia (AM) | 928 | 103 | 15829 | 41 |
| Zimbabwe (ZW) | 924 | 103 | 15597 | 37 |
| Thailand (TH) | 920 | 103 | 14232 | 40 |
| Bangladesh (BD) | 917 | 103 | 14588 | 38 |
| Senegal (SN) | 915 | 103 | 15661 | 35 |
| Serbia (RS) | 909 | 103 | 14391 | 41 |
| Pakistan (PK) | 905 | 103 | 14566 | 39 |
| Cameroon (CM) | 899 | 103 | 15222 | 34 |
| Algeria (DZ) | 893 | 103 | 15307 | 36 |
| Peru (PE) | 886 | 103 | 12944 | 42 |
| Rwanda (RW) | 883 | 103 | 13284 | 35 |
| Latvia (LV) | 882 | 103 | 14454 | 41 |
| Kazakhstan (KZ) | 876 | 103 | 15056 | 39 |
| Azerbaijan (AZ) | 869 | 103 | 14810 | 36 |
| Qatar (QA) | 865 | 103 | 16012 | 36 |
| Lithuania (LT) | 853 | 103 | 13432 | 42 |
| Lebanon (LB) | 849 | 103 | 14620 | 35 |
| Slovakia (SK) | 830 | 103 | 11952 | 42 |
| Vietnam (VN) | 830 | 103 | 12801 | 42 |
| Venezuela (VE) | 827 | 103 | 14200 | 37 |
| Sri Lanka (LK) | 808 | 103 | 13890 | 38 |
| Bahrain (BH) | 799 | 103 | 14351 | 36 |
| Costa Rica (CR) | 797 | 103 | 13643 | 42 |
| Dominican Republic (DO) | 791 | 103 | 13875 | 37 |
| Tanzania (TZ) | 791 | 103 | 13473 | 38 |
| Uzbekistan (UZ) | 788 | 103 | 13457 | 39 |
| Slovenia (SI) | 785 | 103 | 11800 | 40 |
| Ecuador (EC) | 780 | 103 | 12799 | 37 |
| Ethiopia (ET) | 773 | 103 | 12807 | 34 |
| Kuwait (KW) | 751 | 103 | 13443 | 34 |
| Mozambique (MZ) | 749 | 103 | 13216 | 35 |
| Jordan (JO) | 742 | 103 | 12807 | 37 |
| Angola (AO) | 734 | 103 | 13026 | 31 |
| Nepal (NP) | 732 | 103 | 12055 | 38 |
| Oman (OM) | 727 | 103 | 13182 | 34 |
| Uruguay (UY) | 726 | 103 | 11195 | 40 |
| Zambia (ZM) | 720 | 103 | 11516 | 36 |
| Bolivia (BO) | 712 | 91 | 12567 | 35 |
| Panama (PA) | 695 | 103 | 11122 | 38 |
| Iraq (IQ) | 680 | 103 | 11354 | 38 |
| Mongolia (MN) | 670 | 103 | 11483 | 36 |
| Guatemala (GT) | 669 | 103 | 11989 | 38 |
| Cambodia (KH) | 638 | 103 | 11644 | 35 |
| Paraguay (PY) | 594 | 103 | 10140 | 32 |
| Myanmar (MM) | 536 | 77 | 9895 | 29 |
| Cote d'Ivoire (CI) | 199 | 91 | 2747 | 26 |
