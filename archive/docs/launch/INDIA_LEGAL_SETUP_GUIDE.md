# STRYT — India Legal Setup Guide (every document, in order, lowest cost)

> Start with the [Company & Legal Documents master tracker](./COMPANY_DOCS_MASTER_TRACKER.html) for both cities, current decisions, source checks and deadlines. This companion retains the original step numbers.

> **Written:** 12 December 2026. **Updated 13 December 2026:** the founders chose a **Private Limited company with two founders**. Use the company for its own filings. Keep existing operator responsibilities under review until transfer.
> **What this is:** a working checklist. It is **not** advice from a licensed advocate or chartered accountant. Laws and fees change, so check the official portal before you pay.
> **Related:** [free registrations guide](./FREE_COMPANY_AND_PRODUCT_CERTIFICATES.md) · [operator details](../../../legal/operator.yaml) · [data inventory](./DATA_INVENTORY.md) · [app policies](../../../legal/README.md)

**How sure am I about each fact?**

| Mark | Meaning |
|---|---|
| **[Official]** | I read it in the government or provider page or PDF. |
| **[Secondary]** | I read it only on law-firm, news or consultant sites. Confirm before relying on it. |
| **[Estimate]** | My own judgement. Get real quotes. |
| **[Confirm]** | Sources disagree or I could not verify it. |

---

## 0. Read this first

### 0.1 Deadlines

| Date | What starts | Where in this guide |
|---|---|---|
| **Already in force** | IT Rules changes of February 2026 (faster complaint handling, 3-monthly user reminder) | D15 |
| **Already in force** | Consumer Protection (E-Commerce) Rules 2020, CERT-In cyber directions | D17, D22 |
| **Already needed** | FSSAI licence if users can order food through STRYT | D8 |
| **21 June 2026 for then-covered aggregators** | National registration of gig and platform workers by online aggregators | D30 |
| **Already needed** | TDS duty of an e-commerce operator (only bites for some sellers) | D10 |
| **1 January 2027** (about 3 weeks away) | E-Commerce Amendment Rules 2026 | D16, D17, D26, D27 |
| **About 13 May 2027** | Main duties under the Digital Personal Data Protection (DPDP) law | D14, D21 to D24 |
| **1 July 2027** | Country-of-origin search and sort for imported goods [Official] | Part 10 |

### 0.2 The five biggest risks today

1. **Food ordering exists in code. Verify live access and licence evidence immediately.**
2. **Until the company is formed, your liability is personal.** A claim against STRYT can reach your own money and property.
3. **Ownership of the code is not fully on paper** if anyone other than the owner wrote part of it (D6).
4. **Verify separate, versioned seller acceptance** (D16).
5. **Free-plan logs and restores need independently verified coverage** (D23).

### 0.3 Company filing needs a professional

You **cannot** file a private limited company fully alone: the incorporation form must be certified with the digital signature of a practising CA, CS, cost accountant or advocate. [Secondary]

---

## 1. Decide the business form (do this before any filing)

Every registration is made in one name. If you change the form later, you repeat most of them.

| Form | Owners | Is your personal property protected? | Setup cost (all-in) | Yearly upkeep | Can you do it alone? |
|---|---|---|---|---|---|
| Sole proprietorship (today) | Exactly 1 | **No** | About ₹0 | Your income tax return | Yes |
| Partnership firm | 2 or more | No | Deed + stamp duty [Confirm] | Firm tax return | Mostly |
| One Person Company (OPC) | 1 | Yes | ₹6,500 to ₹11,000 [Secondary] | ₹15,000 to ₹40,000 [Secondary] | No |
| LLP | 2 or more | Yes | ₹6,000 to ₹20,000 [Secondary] | ₹5,000 to ₹15,000 [Secondary] | No |
| **Private Limited (chosen)** | 2 or more | Yes | See the [company guide](./PVT_LTD_SETUP_GUIDE.md) | ₹15,000 to ₹40,000 [Estimate] | No |

**Chosen structure** — two-founder Private Limited. Check all existing operator liabilities now. Transfer rights and contracts explicitly.

---

## 2. Prepare one folder first (1 day, ₹0)

Keep it **outside this Git repository**. Never commit ID documents.

- [ ] Each founder's PAN card (full list in the [company guide](./PVT_LTD_SETUP_GUIDE.md))
- [ ] Each founder's Aadhaar, with the linked mobile phone in hand for OTPs
- [ ] Passport photo and a signature scan
- [ ] Latest electricity bill of the business address
- [ ] If the property is not in the company's name: an owner NOC (company guide T3) or a rent agreement
- [ ] Company bank account number, IFSC and a cancelled cheque (after incorporation)
- [ ] One business mobile number and business email
- [ ] A company rubber stamp, after incorporation (about ₹150 to ₹300) [Estimate]
- [ ] A two-line business description, the same everywhere: *"STRYT is an online platform where people find local businesses and service providers, book, order and contact them. Payments go directly from buyer to seller."*

**Safety rules**

- Follow official cross-links and check the exact host before entering any sensitive data.
- Never give a consultant your OTP or password. Type it yourself.
- Do not send an unmasked Aadhaar to any private company.

---

## 3. Master list, in the correct order

**Status:** *Have* = exists · *Update* = exists but has gaps · *Missing* = make it from scratch.

**Company order** — future company applications use its own identity. Review the proprietor’s current tax and operating duties immediately. D1 company PAN arrives with incorporation.

| # | Document | Status | Needed? | Government fee | Do it yourself? | By when |
|---|---|---|---|---|---|---|
| D1 | PAN | Verify both founders separately | Yes | Company PAN through Part B | Linked | At formation |
| D2 | Business mailboxes and public contact | Update | Yes | ₹0 | Yes | Now |
| D3 | Udyam | Check company eligibility | Recommended | Free | Yes | After company and bank setup |
| D4 | Workplace registration | Confirm applicability | State-specific | Check live slab | Yes | From workplace coverage |
| D5 | Company current account | Activate after incorporation | Needed for subscriptions | Bank tariff | Yes | Before share payments |
| D6 | Rights assignments | Verify chain now | Yes | Confirm duty | Counsel review | Before company use |
| D7 | Trademark TM-A | Verify company eligibility | Recommended | ₹4,500 or ₹9,000 per online mark and class | Yes | After assignment |
| D8 | FSSAI Central licence (e-commerce) | Missing | Yes, for food orders | ₹7,500 per year | Yes | Now |
| D9 | Food seller licence records | Missing | Yes, for food sellers | ₹0 | Yes | With D8 |
| D10 | TAN and TDS | Review proprietor now, company TAN via Part B | Conditional | See master | CA | Before first relevant credit or payment |
| D11 | GST opinion | Review existing and new flows | Priority | Request quote | CA | Now |
| D12 | Professional tax | Check both states | Conditional | State schedule | CA | At trigger |
| D13 | Terms and Conditions | Update | Yes | ₹0 | Yes | Before 1 January 2027 |
| D14 | Privacy Policy and separate DPDP notice | Update / Missing | Yes | ₹0 | Yes | Before 13 May 2027 |
| D15 | Grievance Redressal Policy | Update | Yes | ₹0 | Yes | Now |
| D16 | Seller (Merchant) Agreement with acceptance | Update | Yes | ₹0 | Yes | Before 1 January 2027 |
| D17 | Legal details page and "how we rank" page | Missing | Yes | ₹0 | Yes | Before 1 January 2027 |
| D18 | Review of the other app policies | Update | Yes | ₹0 | Yes | Before 1 January 2027 |
| D19 | Complaint register | Missing | Yes | ₹0 | Yes | Now |
| D20 | Official request procedure | Check on-call coverage | Yes | Internal | With counsel | Now |
| D21 | Data list and provider data agreements | Update / Missing | Yes | ₹0 | Yes | Before 13 May 2027 |
| D22 | Cyber incident plan and CERT-In contact letter | Missing | Yes | ₹0 | Yes | Now |
| D23 | Retention, log coverage and restore tests | Review | Yes | Verify cost | Partly | Now |
| D24 | Identity document (KYC) rule: no Aadhaar | Missing | Yes | ₹0 | Yes | Now |
| D25 | Dark pattern self-audit and certificate | Missing | Yes | ₹0 | Yes | Check now and by 1 January 2027, then yearly |
| D26 | National Consumer Helpline partnership | Missing | Yes | ₹0 | Yes | Before 1 January 2027 |
| D27 | Accounts, invoices and tax return calendar | Missing | Yes | Varies | Partly | Ongoing |
| D28 | Play organisation conversion | Verify existing account | Android | US$25 only for new account | Owner | Before company release |
| D29 | Apple App Store declarations | Missing | Only for iOS | US$99 per year | Yes | Before iOS release |
| D30 | Gig and platform workers | Verify dates and scope | Conditional | Check notices | With counsel | Immediately |

---

## Part 1. Identity of the business

### D1. PAN

- **Why:** tax, bank, trademark, FSSAI and TDS all ask for it. The company gets its own PAN with incorporation; each founder also needs a personal PAN.
- **If you have one:** do nothing. Holding two PANs is illegal.
- **If you do not:** incometax.gov.in → Instant e-PAN → Aadhaar OTP. Free, a few minutes.

### D2. Business mailboxes and public contact

- **Why:** the law requires published contacts that actually answer. `stryt.in` mail is set up at Hostinger.
- **Do:**
  1. In the Hostinger email panel, create `grievance@`, `support@`, `privacy@` and `security@stryt.in` (aliases are enough).
  2. Forward all of them to one inbox you check **every day**.
  3. Send a test mail to each and reply to it.
  4. Move the domain registration to the company's name once it exists, with auto-renew on and two-step login.
- **Cost:** ₹0 extra if your plan already allows aliases.

### D3. Udyam registration (MSME certificate)

- **Why:** free proof that the business exists. It can help with a bank account. Qualifying small enterprises may receive a trademark fee reduction.
- **Portal:** https://udyamregistration.gov.in
- **Need:** a director's Aadhaar and linked mobile, the company's PAN and bank account.
- **Steps:**
  1. Choose "For New Entrepreneurs".
  2. Enter the authorised director's Aadhaar and name, verify OTP.
  3. Organisation type: **Private Limited Company**. Use the company's name and PAN.
  4. Enter the actual company address and bank details.
  5. Pick the actual activity using the current NIC selector. Check portal and programming classifications.
  6. Submit and download the certificate.
- **Cost / time:** ₹0, about 20 minutes. Do not pay anyone for this.

### D4. MP Shop and Establishment certificate (Gumasta)

- **Why:** the state registration for a commercial establishment, and a second business proof for the bank. Registering the office in Bengaluru? Use e-Karmika instead ([company guide §2](./PVT_LTD_SETUP_GUIDE.md)).
- **Law now:** Madhya Pradesh moved registration fully online in December 2025. The fee cannot exceed ₹2,500, the certificate is generated by the portal, changes must be reported within 7 days and closure within 10 days. Apply within 30 days of the Act becoming applicable to the establishment. [Official]
- **Portal:** https://labour.mponline.gov.in
- **Need:** PAN, Aadhaar, Samagra or Voter ID, electricity bill with owner NOC or rent agreement, photo of the premises with a STRYT name board. The portal may ask for less now. [Confirm]
- **Steps:** register on the portal → Shops and Establishments → new registration → category "commercial establishment" → employees: the real number (0 if none) → upload → pay → download and display the certificate.
- **Cost:** check the live slab under the [MP amendment](https://www.mpvidhansabha.nic.in/Bill%202025/ACT%20No%2025%20of%202025.pdf). The ₹2,500 cap is not a price quote.

### D5. Business current account

- **Why:** keeps business money separate. This makes tax filing and any later dispute much easier.
- **Need:** certificate of incorporation, company PAN, Memorandum and Articles, a board resolution and both directors' KYC. The incorporation form can apply for the account. [Secondary]
- **Do:** ask two or three banks for a company current account with the lowest minimum balance. Compare minimum balance and charges, not the opening fee.

---

## Part 2. Own what you built

### D6. Code, design and content ownership letters

- **Why:** under the Copyright Act, the person who writes code or draws a design owns it, unless they are your employee doing their job, or they **assign it to you in writing**. A verbal "it is yours" is not enough.
- **Who must sign:** **both founders** and everyone else who made code, design, logo, photos, videos or text, including family, friends and freelancers, assigning it to the company. This repository's history has one commit under the account `mbirla-infinevocloud`. Find out who that is. If they worked for a company when they wrote it, ask that company for the letter.
- **Do:** fill template T2 of the [company guide](./PVT_LTD_SETUP_GUIDE.md) for each person, both sides sign with two witnesses, pay stamp duty by e-stamp (ask the vendor which article and amount apply), and keep the signed original.
- **Cost:** stamp duty only. [Confirm the amount]
- **Also:** check licences of bought or downloaded fonts, icons and images.

---

## Part 3. Protect the name

### D7. Trademark application

- **Why:** stops others using your name. Domain ownership alone does not give this.
- **Fee:** ₹4,500 per class online for individuals, eligible small enterprises and startups; ₹9,000 for others. [Secondary] Have the Udyam certificate **before** you file.
- **Free help** — verify the [current SIPP scheme](https://www.ipindia.gov.in/) and eligibility before assuming facilitator support.
- **Classes:** file **35** first (online marketplace). Add **42** (software service) and **9** (downloadable app) when you can.
- **Steps:**
  1. On https://ipindia.gov.in open the trademark public search. Search `STRYT`, `STRIT`, `STRYTE` and `STREET`, including the "phonetic" search, in classes 9, 35 and 42. If a close name exists, get advice before filing.
  2. Create an e-filing login at https://ipindiaonline.gov.in. You can sign with **Aadhaar eSign** instead of a paid digital signature. [Official]
  3. File form **TM-A**. Applicant: the company (prove small-enterprise or startup eligibility for ₹4,500). Mark: the **word** STRYT first (logo later, as a separate application).
  4. Suggested wording, class 35: *"Providing an online marketplace for buyers and sellers of goods and services; online business directory and advertising services for local businesses."*
  5. Class 42: *"Software as a service for discovering, booking and ordering from local businesses."*
  6. "Used since": give a date only if you can prove it (you must file an affidavit with proof). Otherwise choose "proposed to be used".
  7. Pay and note the application number. You may now write STRYT™ (not ®).
- **After filing:** watch the status monthly. Answer an examination report within the applicable one-month window from receipt, checking the notice. Others can oppose for 4 months after publication. Full registration often takes 12 to 18 months or more. Renew every 10 years. [Secondary]

---

## Part 4. Licences and tax

### D8. FSSAI Central licence for e-commerce

- **Why:** an e-commerce food business needs a **Central** licence **whatever its turnover**. The fee list dated April 2026 shows "E-Commerce, no restriction on turnover threshold, Central License, ₹7,500 per year". [Official]
- **Does it apply to you?** Yes if users can order or buy food through STRYT. The dining and takeaway business types in the app have a cart and "Place Order". If you only *list* restaurants with no ordering, the answer is less clear; ask before relying on that.
- **If you cannot pay yet:** switch food ordering **off** until the licence arrives (an app change).
- **Portal:** https://foscos.fssai.gov.in
- **Steps:**
  1. Sign up → apply for licence → Central → kind of business **E-Commerce**.
  2. Fill Form B with the actual head office address.
  3. Upload what the portal lists. Usually: a director's ID and address proof, proof of premises, Udyam or Shop certificate, a food safety plan or declaration, list of food categories and areas served. [Confirm on the portal]
  4. Budget ₹7,500 for a year and confirm the payable amount and next fee date on FoSCoS.
  5. Reply to queries quickly. Allow 30 to 60 days. [Estimate]
- **After:** show the 14-digit number in the app, on the website and on any receipt. A licence issued from April 2026 has no expiry date but stays alive only while the yearly fee is paid. [Secondary]

### D9. Food seller licence records

- **Why:** STRYT must not list a food seller without their own FSSAI number, and must display it. [Secondary]
- **Make:** a required "FSSAI registration or licence number" field in seller onboarding, a copy of the certificate, a check on FoSCoS, the number shown on the seller's page and receipts, and the declaration in template T7.
- **Cost:** ₹0 to you. The seller pays for their own registration.

### D10. TAN and TDS as an e-commerce operator

- **Why** — covered resident seller payments generally attract 0.1% withholding on gross amounts under the [2025 Act](https://www.incometaxindia.gov.in/documents/d/guest/income_tax_act_2025_as_amended_by_fa_act_2026-pdf) §393(1) table 8(v), including buyer-to-seller payments. Check exceptions and earlier §194-O periods.
- **Exempt:** an individual or HUF seller who gave PAN or Aadhaar and whose sales through you stay at or below ₹5 lakh in the tax year. Firms and companies have no such limit. Without PAN the rate is much higher. [Secondary]
- **Do now** — confirm legal basis, restrict access and capture tax evidence and annual totals for sellers where required.
- **Ask a CA:** how to deduct when the money never passes through STRYT.
- **TAN:** company application via SPICe+ Part B. Ask a CA about a separate existing operator obligation immediately.
- **Returns:** check monthly deposits and [Form 140](https://www.incometax.gov.in/iec/foportal/newformpage/forms/form140-um) quarterly for resident non-salary deductions under the 2025 Act.

### D11. GST written opinion

- **General rule:** a service business registers when yearly turnover passes **₹20 lakh** in Madhya Pradesh. Do not register just for a certificate: after registration you must file returns even with zero sales.
- **Compulsory GST:** test §9(5) before applying a turnover threshold. Check restaurant premises, accommodation, housekeeping and [delivery from 1 November 2026](https://egazette.gov.in/WriteReadData/2026/277456.pdf). Check statutory supplier registration liability for the relevant exceptions and exclude postal and courier services from the new delivery entry. Test the [₹20,000 per person per month and continuous 90-day accommodation conditions](https://gstcouncil.gov.in/sites/default/files/2024-09/central-tax-rate-04-2024-12072024.pdf). Direct payment alone cannot answer this. Analyse §52 separately.

- **Send the CA these questions:**
  1. Buyers pay sellers directly. Is STRYT liable under section 9(5)?
  2. Which of food, PG/hotel stay, home services and delivery are covered? Are long PG stays exempt?
  3. If liable, from which date, and what about past orders?
  4. Do we need GST registration now? Do we need TAN and TDS (D10)? MP professional tax (D12)?
- **If registering:** [GST portal](https://www.gst.gov.in/). Confirm taxpayer or collector capacity, DSC and processing time with your CA.
- **Cost:** CA opinion ₹2,000 to ₹5,000. [Estimate]

### D12. MP professional tax enrolment

- Madhya Pradesh charges professional tax on many people carrying on a trade or profession, up to ₹2,500 a year. Sources disagree on who must enrol and from what turnover. [Confirm]
- Ask the CA (D11) or check https://mptax.mp.gov.in.

---

## Part 5. App policies and agreements

These cost **₹0 if drafted in-house**. Your developer or an AI assistant can draft them; one advocate review is the best place to spend money. The current files are in [`legal/`](../../../legal/README.md). Check literal proprietor details as well as placeholders. After approval, run `node scripts/apply-legal-operator.mjs`, raise the legal version and ask users to accept again when rights or duties change.

### D13. Terms and Conditions (update)

- [ ] Remove the clause letting STRYT alone appoint the arbitrator. Courts have held one-sided appointment unenforceable. [Secondary] Simplest fix: courts at Indore, and say clearly that consumer rights and consumer commissions are not affected.
- [ ] Say when STRYT can suspend accounts and remove content, and that breaking the law can bring penalties (needed for the 3-monthly reminder).
- [ ] Explain delivery: who delivers, who is responsible, refunds.
- [ ] State that STRYT does not hold money; buyers pay sellers directly.
- [ ] Keep the 18+ rule.

### D14. Privacy Policy and a separate DPDP notice

- **Use a separate screen as a design choice.** It must be understandable on its own, not buried in the policy. [Official, DPDP Rules, rule 3] So one tick for "18+, Terms and Privacy" is unlikely to be enough for consent.
- **The notice must contain:** the personal data, item by item; each purpose and the service it enables; a link to withdraw consent (as easy as giving it), use rights and complain to the Data Protection Board.
- **Languages** — check the English and Eighth Schedule language choice in DPDP Act §5(3). Confirm the implementation with counsel.
- **Also add to the policy:** contact person for data questions; how to access, correct, erase and **nominate** someone; a stated reply time of not more than **90 days**; providers that receive data; data stored outside India; breach notice; retention (D23).
- **Children** — review verifiable parental consent, tracking restrictions and exceptions. An 18+ checkbox alone cannot resolve actual processing of children's data.
- **Penalties** under the DPDP Act go up to ₹250 crore for weak security. Small size is not an exemption.

### D15. Grievance Redressal Policy (update now)

The IT Rules set tighter limits than your current 15 days. [Official]

| Complaint | Time limit |
|---|---|
| Acknowledge any complaint | 24 hours |
| Resolve | **7 days** |
| Request to remove prohibited content (most types) | 36 hours |
| Nude, sexual or impersonation content about a person, reported by them | **2 hours** |
| Court order or authorised government takedown notice | **3 hours** |
| Give information to an authorised agency on order | 72 hours |

The E-Commerce Rules allow 48 hours to acknowledge and one month to resolve; follow the stricter IT limits.

- [ ] Publish the officer's name, contact and how to complain, reachable from the home screen.
- [ ] Give each complaint a ticket number and send the user a copy of it (needed from 1 January 2027).
- [ ] Tell users they can appeal to the Grievance Appellate Committee.
- [ ] **Every 3 months**, remind all users of the rules, the right to suspend accounts and remove content, and legal penalties. Once a year, tell them about the rules and any change. Set a calendar reminder.

### D16. Seller (Merchant) Agreement

Verify separate seller acceptance evidence in the release build. General user assent alone is insufficient.

- [ ] Show the agreement in seller onboarding with its own tick box. Save seller, version, date and time.
- [ ] Add: delivery duties, FSSAI and other licences, PAN and TDS, true prices, refunds, data handling of customer details, content rights, suspension, indemnity, ending the account.
- [ ] Add: a struck-through "earlier price" must be the **lowest price in the last 30 days** (from 1 January 2027).
- [ ] Ask for and display seller details: legal name, address, contact, GSTIN or Udyam number where they have one, and country of origin and importer for imported goods.
- [ ] Add the food declaration (T7).
- [ ] Ask existing sellers to accept again.

### D17. Legal details page and "how we rank" page

- [ ] One public page with the resident nodal officer arrangement checked separately. Include legal name, address, website, customer care contact, grievance officer, FSSAI number, GSTIN if any.
- [ ] One page explaining in plain words the main things that decide the order of listings, and that paid places are labelled "Sponsored". List key criteria in descending order of importance. Show the seller name on platform invoices at the same font size as the platform name from 1 January 2027.

### D18. Review the other policies

Cookie, refund and cancellation, acceptable use, community guidelines, data retention, account deletion and disclaimer already exist. Read each against the app and check:

- [ ] Account deletion text matches the retention duties in D23.
- [ ] No promise the app cannot keep (for example, "deleted immediately").
- [ ] No charges bundled into another charge.
- [ ] Contacts match D2.

---

## Part 6. Internal records (not published, but the law asks for them)

### D19. Complaint register

A spreadsheet is enough. Columns: ticket number · date and time received · from · channel · type · deadline · acknowledged at · action · closed at · result. Fill it the same day. Keep it for at least one year.

### D20. Police and government request procedure

One page:

1. Accept only written requests. Check the sender's official email domain, name, designation and the law quoted.
2. Call back on a number you find yourself, not the one in the message.
3. Note the deadline: 3 hours for takedown orders, 72 hours for information.
4. Give only what is asked. Save what you removed for **180 days**.
5. Record it in the register. Ask an advocate when unsure.

Also keep a deleted account's registration data for 180 days. [Official] DPDP retention (D23) is longer.

### D21. Data list and provider agreements

- **Data list:** update [the data inventory](./DATA_INVENTORY.md): what you collect, why, where it is stored, who receives it, how long you keep it.
- **Agreements:** the law requires a contract with each company that processes data for you, covering security. Save a copy of each.

| Provider | How to get the data agreement |
|---|---|
| Supabase (database, login, files) | Dashboard → Organization → Documents → request the DPA and e-sign |
| Sentry (crash reports) | Organisation settings → Legal & Compliance → accept |
| Google / Firebase (sign-in, notifications, support mail) | Accept the data processing terms in the console and save a PDF |
| Vercel, Mapbox, Hostinger, TypeSafe | Save the published DPA or ask by email |

Map tile, font and image services also receive users' IP addresses; keep them listed in the Privacy Policy.

Storing data outside India is allowed unless the government restricts a country or a kind of data. Say so in the policy.

### D22. Cyber incident plan and CERT-In contact letter

**Do today:** send template T3 to `info@cert-in.org.in`. Every intermediary must name a point of contact. [Official]

**The plan (2 pages):**

| When | What |
|---|---|
| Immediately | Stop the leak: change keys, block access, keep the evidence |
| Within **6 hours** | Report to CERT-In: `incident@cert-in.org.in` or 1800-11-4949. Data leaks, data breaches, unauthorised access and fake apps all count. [Official] |
| Without delay (from May 2027) | Tell each affected user (template T4) and the Data Protection Board |
| Within **72 hours** (from May 2027) | Send the Board the detailed report: facts, cause, fix, who did it if known, and what you told users |
| After | Write what happened and what you changed |

Also write down who to call, where keys are, and how to restore data.

### D23. Retention, logs and backups

| Duty | Period |
|---|---|
| CERT-In: keep system logs | 180 days |
| IT Rules: removed content and deleted accounts' registration data | 180 days |
| DPDP rules (from May 2027): personal data, traffic data and processing logs | At least 1 year |
| DPDP rules: backups and access monitoring | Ongoing |

- **Gap:** Supabase's pricing page lists **1 day** of logs and **no automatic backups** on the Free plan. [Official page; another Supabase copy differs, so check your dashboard]
- **Free-plan assessment:** test export coverage before the shortest log window lapses. Secure India log storage, encrypted database and object copies and tested restores are separate checks. Renew owner access before relying on the data export script. Verify gaps and price any additional controls.
- **Paid route:** a plan upgrade alone cannot establish the required retention. The current project remains on Free.
- CERT-In says logs may also be stored outside India if you can produce them in reasonable time. [Official FAQ]

### D24. Identity document rule: stop collecting Aadhaar

- **Rule to write:** STRYT does not ask for or accept Aadhaar. Sellers prove identity with PAN plus a shop, Udyam, GST or FSSAI certificate. Only named admins can open these files. Delete them when the purpose ends.
- **Why:** Aadhaar handling has strict rules, and you do not need it.
- **Also** — check current upload controls and legacy records. Restrict access, assess legal holds and approve a safe disposal process.

---

### D30. Gig and platform worker registration

- **National** — assess the 21 June 2026 direction for existing aggregators. Under [Rule 48(2)(c)](https://egazette.gov.in/WriteReadData/2026/272366.pdf), covered aggregators report new workers and exits in real time or daily.
- **Karnataka** — check separate platform and worker registration and the notified welfare fee for covered operations, including seller-paid work.
- **Details:** [company guide C20 and C21](./PVT_LTD_SETUP_GUIDE.md).

---

## Part 7. Consumer protection duties

### D25. Dark pattern self-audit and certificate

The [2026 amendment](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2308759) requires a yearly self-audit and prominent display of the certificate from 1 January 2027. Check the existing advisory now. Open every screen and mark each line:

| Pattern (government list) | What to check in STRYT | Pass? |
|---|---|---|
| False urgency | No fake "only 2 left" or timers | |
| Basket sneaking | Nothing added to the cart by itself | |
| Confirm shaming | No guilt wording on "No" buttons | |
| Forced action | No unrelated sign-up or permission to finish a task | |
| Subscription trap | Cancelling is as easy as joining; account deletion is easy | |
| Interface interference | "No" is as visible as "Yes" | |
| Bait and switch | What you tap is what you get | |
| Drip pricing | All charges shown before the last step | |
| Disguised advertisement | Paid places labelled | |
| Nagging | No repeated pop-ups for the same request | |
| Trick question | No double negatives | |
| SaaS billing | Clear notice before any recurring charge | |
| Rogue malware | No fake security warnings | |

Also check crossed-out prices against the 30-day rule. Fix failures, then sign template T6 and publish it.

### D26. National Consumer Helpline (NCH) partnership

- **Why:** required for e-commerce platforms from 1 January 2027. [Official] It is free. [Official]
- **Steps:**
  1. Open https://consumerhelpline.gov.in/public/convergenceprogram and choose "Sign Up Here".
  2. Download the [undertaking form](https://consumerhelpline.gov.in/public/assets/docs/convergence-doc/company-undertaking.pdf), sign it as an authorised director (before incorporation, as the person running STRYT) and stamp it.
  3. Submit and keep the acknowledgement.
  4. Complaints then arrive on their portal. Answer within 30 days.

---

## Part 8. Money and tax records

### D27. Accounts, invoices and calendar

- Record every receipt and expense monthly in a spreadsheet. Keep bills.
- File the company's audit, ROC forms and income tax return every year ([company guide §5](./PVT_LTD_SETUP_GUIDE.md)).
- When you start charging sellers: issue numbered invoices, publish the price and refund rule, use a licensed payment gateway, recheck GST. **Do not collect buyers' money for sellers**: that can need an RBI payment aggregator licence.
- If stryt.in is on Vercel's free Hobby plan, check the plan terms: Hobby is for non-commercial use. [Confirm]

| When | Task |
|---|---|
| Every month | Accounts, complaint register, backups check |
| Every 3 months | User rules reminder (D15) |
| Monthly and quarterly | TDS deposit every month and statement every quarter, if D10 applies |
| Annual company return | Normally 31 October for income tax absent special cases. Confirm tax year and return form. |
| Every year | FSSAI fee, dark pattern audit, user rules notice, policy review, domain renewal |
| Every 10 years | Trademark renewal |

---

## Part 9. App store documents

### D28. Google Play

- [ ] Privacy Policy link and account deletion link
- [ ] Data safety form that matches D21 exactly
- [ ] Content rating, target audience 18+, ads declaration, app access login for reviewers
- [ ] [Background location declaration](./play-console/BACKGROUND_LOCATION_DECLARATION.md) if the app asks for it
- [ ] Confirm target countries and applicable laws before distribution. Review cross-border data and service providers separately.
- A personal account created after 13 November 2023 needs a closed test with **12 testers for 14 days** in a row. An organisation account needs a D-U-N-S number. [Secondary] After incorporation, convert the existing account to the company (company guide C22).

### D29. Apple App Store (only for iOS)

- The company joins as an **organisation** (D-U-N-S number needed); the company name shows as seller. US$99 a year.
- Fill the privacy labels, give an in-app account deletion path, and keep the same policy links.

---

## Part 10. Only when something happens

| If this happens | Then you need |
|---|---|
| You hire someone | Written appointment letter and IP clause; PF at 20+ and ESI at 10+ employees; a sexual harassment committee at 10+ |
| You sell imported goods listings | Country-of-origin search and sort from 1 July 2027 [Official] |
| You add medicines, alcohol, taxis, insurance or loans | Stop and get advice first; each has its own licence |
| Gig contributions | Check current notifications and interaction with state welfare fees. Review registration separately now. |
| You add AI tools that create images, voice or video | Labelling duties for synthetic content under the IT Rules |

---

## 11. Who can help

### Free

| Help | For | Contact |
|---|---|---|
| MSME Development and Facilitation Office, Indore | Udyam, MSME schemes, guidance | 10, Industrial Estate, Polo Ground, Indore · 0731-2420723 · dcdi-indore@dcmsme.gov.in ([directory](https://dcmsme.gov.in/All_MSME_DIs_TCs.aspx)); phone numbers differ across sources |
| District Trade and Industries Centre, Indore | State schemes, registrations | Visit the office |
| Incubators: Smart Seed Incubation Centre (IIM Lucknow with Indore Smart City), AIC-Prestige, IIT Indore | Mentors, sometimes legal and IP help | Apply to the programme [Secondary] |
| National Consumer Helpline | Consumer complaint process | 1915 |
| District Legal Services Authority | Free legal aid, only if you meet the eligibility rules | District court, Indore |

### Low-cost paid services (examples, not recommendations; I have not used them)

Prices are advertised starting prices seen on 12 December 2026. Government fees and usually 18% GST are extra. Offers change.

| Job | Provider and advertised price | Do it yourself instead? |
|---|---|---|
| Trademark filing | [Vakilsearch](https://vakilsearch.com/trademark-registration) from ₹1,499 (offer shown until 31 December); LegalWiz from ₹1,999 [Secondary]; IndiaFilings from ₹1,899 plus a first-time fee [Secondary] | Yes, D7 |
| FSSAI Central licence | [IndiaFilings](https://www.indiafilings.com/fssai-license/pricing) ₹4,899 + GST | Yes, D8 |
| OPC registration (later) | [Vakilsearch](https://vakilsearch.com/one-person-company-registration) from ₹649; IndiaFilings from ₹2,899; LegalWiz from ₹2,999 [Secondary] | No, needs a professional |
| Privacy policy drafting | [LegalKart](https://www.legalkart.com/en/document/startup-documents/privacy-policy) ₹3,999 (page dated 2024) | Yes. A cheap template is not enough for a marketplace |

### Individual professionals (often cheaper and better than a portal)

- **CA** (GST, TDS, return): ask local CAs or the [ICAI Indore branch](https://circ.icai.org/wp-content/uploads/2026/07/INDORE26.pdf), ICAI Bhawan, Plot 19-B, Scheme No. 78, Indore.
- **CS or CA** (company formation and yearly filings): a practising company secretary or chartered accountant.
- **Advocate** (Terms, Privacy, Seller Agreement review): one who works on IT, data protection and consumer law.

**Before paying anyone:** ask for a written fixed fee with government fee shown separately; check the membership or enrolment number; keep all logins in your own name; get the filed application number and receipt.

---

## 12. Planning costs

Use the master tracker to avoid counting formation and stamp costs twice. Earlier planning allowances were ₹2,000–5,000 for a tax opinion and ₹5,000–20,000 for policy review [Estimate]. Obtain actual quotes for all agreements, taxes, annual work and duty. No fixed all-in minimum is established.

## 13. Your plan, step by step

**14 December 2026 to February 2027:** follow the [company guide §8](./PVT_LTD_SETUP_GUIDE.md), which puts company formation and the registrations in order.

**Do now, without waiting for the company:** D2 mailboxes · D19 register · D22 CERT-In letter · D24 stop Aadhaar · D30 call 14434 · keep food ordering off until FSSAI.

**Before 1 January 2027**
Check and publish D13, D15, D16, D17 for the current operator · fix audit failures and publish D25 · D26 NCH.

**January to March 2027**
Recheck D10, D20, D21 and D23. Current obligations need attention now.

**Before 13 May 2027**
D14 notice screen, rights and nomination · D18 · test the breach plan once.

---

## 14. App changes these documents depend on

A document alone does not make STRYT compliant. These need engineering work:

- [ ] Food ordering off until the FSSAI licence arrives
- [ ] FSSAI number field, check and display
- [ ] Seller agreement acceptance record; seller PAN and business type
- [ ] Separate privacy notice and consent screen; withdraw and nominate options
- [ ] 3-monthly reminder; complaint ticket number and copy to the user
- [ ] Legal details and ranking pages; "Sponsored" labels
- [ ] 30-day lowest price rule for crossed-out prices
- [ ] Verify that unnecessary Aadhaar collection is disabled
- [ ] Log export and scheduled backups

---

## Templates

Fill the parts in `[ ]`.

### T1 and T2. Office NOC and assignment of code

Use **T3** (office no-objection) and **T2** (assignment to the company) in the [company setup guide](./PVT_LTD_SETUP_GUIDE.md). Keep full duration and worldwide territory in any assignment: if they are left out, the Copyright Act assumes 5 years and India only.

### T3. CERT-In point of contact (email to info@cert-in.org.in)

> Subject: Point of Contact information — STRYT
> Name: [ ] · Designation: [Director, or Founder before incorporation] · Organisation: [company name or STRYT] · Office address: [ ] · Email: security@stryt.in · Mobile: [ ] · Office phone: [ ] · Fax: not applicable

### T4. Breach notice to a user

> What happened and when: [ ]
> What data of yours was involved: [ ]
> What this may mean for you: [ ]
> What we have done: [ ]
> What you should do: [ ]
> Contact for questions: [name, privacy@stryt.in]

### T5. Complaint acknowledgement

> We received your complaint on [date, time]. Ticket number: [ ]. A copy is below. We aim to resolve it by [date, within 7 days]. Grievance Officer: [name, grievance@stryt.in].

### T6. Dark pattern self-declaration

> I, [name], [director of company name / person running STRYT], declare that on [date] I reviewed the STRYT app (version [ ]) and website against the Guidelines for Prevention and Regulation of Dark Patterns, 2023. [No dark pattern was found / These were found and fixed: ]. Next review due: [date].
> Signature · stamp

### T7. Food seller declaration

> I hold a valid FSSAI [registration/licence] no. [ ] for this business and premises. I will keep it valid and stop affected sales and tell STRYT immediately of any suspension, expiry, recall or cancellation. I am responsible for the food's safety, labelling and price.

---

## Sources

**Official**
[DPDP Rules 2025](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf) ·
[IT Intermediary Rules, updated 10 February 2026](https://www.meity.gov.in/static/uploads/2026/04/93820275c4f00a64fd82884731b6dec4.pdf) ·
[CERT-In Directions 2022](https://www.cert-in.org.in/PDF/CERT-In_Directions_70B_28.04.2022.pdf) ·
[CERT-In FAQ](https://www.cert-in.org.in/PDF/FAQs_on_CyberSecurityDirections_May2022.pdf) ·
[FSSAI kind of business and fee list, April 2026](https://foscos.fssai.gov.in/assets/docs/Revised_2ndApril2026KindofBusinessEligibility.pdf) ·
[NCH convergence programme](https://consumerhelpline.gov.in/public/convergenceprogram) ·
[IP India eSign FAQ](https://ipindiaonline.gov.in/Trademarkefiling/Extras/FAQESign.aspx) ·
[Supabase pricing](https://supabase.com/pricing)

**Secondary**
E-Commerce Amendment Rules 2026 (PIB release ID 2308759 and SCC Online, September 2026) ·
[MP Shops Act amendment](https://www.india-briefing.com/news/madhya-pradesh-shops-establishments-act-2025-digital-compliance-42609.html) ·
[TDS for e-commerce operators](https://fiscalzenith.com/tds-on-e-commerce-sales-section-194o-under-the-income-tax-act-2025/) ·
[Google testing rule](https://support.google.com/googleplay/android-developer/answer/14151465) ·
[Country-of-origin filter](https://www.scconline.com/blog/post/2026/02/21/legal-metrology-packaged-commodities-amendment-rules-2026-explained/)
