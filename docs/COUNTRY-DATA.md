# Country data: what each country really has

Written by `node scripts/country-report.mjs` from `data/countries/` (data of 2026-12-07).
A service is an organisation Wikidata files under that country, with an official
website, not closed, ranked by how many Wikipedia editions cover it. Tasks and Crew
jobs are what the page builds from those services, counted with the page's own
tables. Nothing is padded: a country with few entries on Wikidata shows few.

- Countries: **105**. Services: **109592**. Tasks: **10765**. Crew jobs, added up country by country: **1691770**.
- Distinct Crew jobs across all countries - what "See all jobs" holds, a service listed in several countries counted once: **1027183**.
- 500 or more services (Integrations): **104** countries. 200 or more: **104**. Under 200: **1**.
- Tasks are the everyday tasks, each once and naming no company (since Nov 28), so a country has about a hundred: **102** countries have 100 or more. 500 or more Crew jobs: **105** countries.

| Country | Services | Tasks | Crew jobs | Kinds |
|---|---:|---:|---:|---:|
| United Kingdom (GB) | 1808 | 103 | 25407 | 45 |
| Germany (DE) | 1765 | 103 | 24852 | 45 |
| Canada (CA) | 1696 | 103 | 24122 | 45 |
| United States (US) | 1695 | 103 | 22334 | 44 |
| Australia (AU) | 1639 | 103 | 23540 | 45 |
| France (FR) | 1636 | 103 | 23448 | 45 |
| Netherlands (NL) | 1624 | 103 | 23103 | 45 |
| Italy (IT) | 1614 | 103 | 23298 | 45 |
| Spain (ES) | 1604 | 103 | 23226 | 45 |
| Japan (JP) | 1545 | 103 | 21335 | 45 |
| Switzerland (CH) | 1497 | 103 | 21970 | 44 |
| Belgium (BE) | 1436 | 103 | 21499 | 43 |
| Sweden (SE) | 1433 | 103 | 21294 | 43 |
| Austria (AT) | 1424 | 103 | 21076 | 44 |
| Denmark (DK) | 1416 | 103 | 21072 | 42 |
| Russia (RU) | 1407 | 103 | 19542 | 44 |
| New Zealand (NZ) | 1381 | 103 | 20537 | 43 |
| Ireland (IE) | 1354 | 103 | 20705 | 43 |
| Mexico (MX) | 1323 | 103 | 19743 | 44 |
| India (IN) | 1322 | 103 | 19440 | 43 |
| Israel (IL) | 1319 | 103 | 19609 | 43 |
| China (CN) | 1314 | 103 | 18956 | 44 |
| Poland (PL) | 1307 | 103 | 17560 | 42 |
| Norway (NO) | 1302 | 103 | 18100 | 44 |
| Ukraine (UA) | 1290 | 103 | 19042 | 44 |
| Brazil (BR) | 1286 | 103 | 18599 | 44 |
| Finland (FI) | 1281 | 103 | 19553 | 44 |
| Czechia (CZ) | 1262 | 103 | 18286 | 43 |
| South Korea (KR) | 1253 | 103 | 19113 | 44 |
| Nigeria (NG) | 1253 | 103 | 19023 | 41 |
| Türkiye (TR) | 1225 | 103 | 17338 | 42 |
| Singapore (SG) | 1200 | 103 | 19102 | 42 |
| Argentina (AR) | 1182 | 103 | 18113 | 44 |
| Portugal (PT) | 1137 | 103 | 16530 | 41 |
| Indonesia (ID) | 1117 | 103 | 15981 | 42 |
| Ghana (GH) | 1106 | 103 | 17542 | 38 |
| Greece (GR) | 1105 | 103 | 16414 | 42 |
| Romania (RO) | 1099 | 103 | 16117 | 42 |
| South Africa (ZA) | 1080 | 103 | 16032 | 44 |
| Taiwan (TW) | 1076 | 103 | 15625 | 42 |
| United Arab Emirates (AE) | 1066 | 103 | 17476 | 38 |
| Egypt (EG) | 1032 | 103 | 16386 | 38 |
| Philippines (PH) | 1032 | 103 | 16299 | 41 |
| Uganda (UG) | 1030 | 103 | 17122 | 41 |
| Malaysia (MY) | 1022 | 103 | 16395 | 39 |
| Morocco (MA) | 1021 | 103 | 17214 | 40 |
| Estonia (EE) | 999 | 103 | 15167 | 41 |
| Hungary (HU) | 992 | 103 | 14644 | 43 |
| Chile (CL) | 987 | 103 | 14874 | 41 |
| Colombia (CO) | 983 | 103 | 14765 | 41 |
| Bulgaria (BG) | 970 | 103 | 14809 | 42 |
| Croatia (HR) | 963 | 103 | 14737 | 41 |
| Namibia (NA) | 961 | 103 | 15870 | 39 |
| Saudi Arabia (SA) | 955 | 103 | 15909 | 37 |
| Georgia (GE) | 953 | 103 | 15721 | 40 |
| Tunisia (TN) | 952 | 103 | 15425 | 38 |
| Botswana (BW) | 943 | 103 | 15657 | 34 |
| Hong Kong (HK) | 941 | 103 | 14308 | 39 |
| Kenya (KE) | 930 | 103 | 15289 | 37 |
| Armenia (AM) | 928 | 103 | 15381 | 41 |
| Zimbabwe (ZW) | 924 | 103 | 15336 | 37 |
| Thailand (TH) | 920 | 103 | 14409 | 40 |
| Bangladesh (BD) | 917 | 103 | 14810 | 38 |
| Senegal (SN) | 915 | 103 | 15366 | 35 |
| Serbia (RS) | 909 | 103 | 14210 | 41 |
| Pakistan (PK) | 905 | 103 | 14863 | 38 |
| Cameroon (CM) | 899 | 103 | 15055 | 34 |
| Algeria (DZ) | 893 | 103 | 15265 | 36 |
| Peru (PE) | 886 | 103 | 13067 | 42 |
| Rwanda (RW) | 883 | 103 | 13474 | 34 |
| Latvia (LV) | 882 | 103 | 14066 | 41 |
| Kazakhstan (KZ) | 876 | 103 | 14706 | 39 |
| Azerbaijan (AZ) | 869 | 103 | 14571 | 36 |
| Qatar (QA) | 865 | 103 | 15431 | 35 |
| Lithuania (LT) | 853 | 103 | 13218 | 42 |
| Lebanon (LB) | 849 | 103 | 14397 | 34 |
| Slovakia (SK) | 830 | 103 | 11717 | 42 |
| Vietnam (VN) | 830 | 103 | 13042 | 42 |
| Venezuela (VE) | 827 | 103 | 13877 | 37 |
| Sri Lanka (LK) | 808 | 103 | 13881 | 38 |
| Bahrain (BH) | 799 | 103 | 13930 | 36 |
| Costa Rica (CR) | 797 | 103 | 13332 | 42 |
| Dominican Republic (DO) | 791 | 103 | 13489 | 37 |
| Tanzania (TZ) | 791 | 103 | 13434 | 38 |
| Uzbekistan (UZ) | 788 | 103 | 13474 | 39 |
| Slovenia (SI) | 785 | 103 | 11569 | 40 |
| Ecuador (EC) | 780 | 103 | 12739 | 37 |
| Ethiopia (ET) | 773 | 103 | 12910 | 34 |
| Kuwait (KW) | 751 | 103 | 13019 | 34 |
| Mozambique (MZ) | 749 | 103 | 12772 | 34 |
| Jordan (JO) | 742 | 103 | 12731 | 36 |
| Angola (AO) | 734 | 103 | 12737 | 31 |
| Nepal (NP) | 732 | 103 | 12241 | 37 |
| Oman (OM) | 727 | 103 | 12812 | 34 |
| Uruguay (UY) | 726 | 103 | 10920 | 40 |
| Zambia (ZM) | 720 | 103 | 11565 | 36 |
| Bolivia (BO) | 712 | 91 | 12185 | 35 |
| Panama (PA) | 695 | 103 | 10910 | 38 |
| Iraq (IQ) | 680 | 103 | 11542 | 37 |
| Guatemala (GT) | 670 | 103 | 11610 | 38 |
| Mongolia (MN) | 670 | 103 | 11351 | 36 |
| Cambodia (KH) | 638 | 103 | 11428 | 35 |
| Paraguay (PY) | 594 | 103 | 9850 | 32 |
| Myanmar (MM) | 536 | 77 | 9931 | 29 |
| Cote d'Ivoire (CI) | 199 | 91 | 2902 | 26 |
