import React, { useState, useRef, useEffect } from 'react';
import { useLanguage } from '../../hooks/useLanguage';

export const HERITAGE_STORIES = [
  {
    id: 1,
    chapter_km: 'ជំពូកទី ១',
    chapter_en: 'Chapter I',
    name_km: 'អាម៉ុកត្រីរ៉ស់បុរាណក្នុងកន្ទោងស្លឹកចេក',
    name_en: 'Traditional Steamed Fish Amok',
    category_km: 'ម្ហូបជាតិប្រចាំប្រទេស',
    category_en: 'National Culinary Treasure',
    image: '/heritage/heritage-1.jpg',
    story_km: 'អាម៉ុក ជាកេរដំណែលម្ហូបជាតិខ្មែរដ៏ពិសា មានប្រវត្តិសាស្ត្រយូរលង់តាំងពីរជ្ជកាលអង្គរ។ សាច់ត្រីរ៉ស់ស្រស់ៗត្រូវបានចិញ្ច្រាំ និងកូរជាមួយគ្រឿងបុកលឿង (ស្លឹកគ្រៃ រមៀត រំដេង ខ្ទឹមស) លាយខ្ទិះដូងខាប់ រួចទ្រាប់ដោយស្លឹកញព្រៃ និងខ្ចប់ក្នុងកន្ទោងស្លឹកចេកចំហុយក្តៅៗ។ ក្លិនឈ្ងុយសាយភាយ និងរសជាតិផ្អែមស្រទន់នៃគ្រឿងខ្មែរ ធ្វើឱ្យអាម៉ុកក្លាយជាតំណាងនៃវប្បធម៌ម្ហូបខ្មែរលើឆាកអន្តរជាតិ។',
    story_en: 'Fish Amok is Cambodia\'s royal culinary masterpiece with roots dating back to the Angkorian Empire. Fresh Tonle Sap river fish is gently folded with golden kroeung paste, fragrant wild noni leaves, and rich coconut cream, then steamed in folded banana leaf parcels until silky and aromatic.',
    ingredients_km: 'ត្រីរ៉ស់ទន្លេសាប, ស្លឹកញព្រៃ, គ្រឿងបុកលឿង, ខ្ទិះដូងដើម, ម្ទេសប្លោកក្រហម',
    ingredients_en: 'Tonle Sap River Fish, Wild Noni Leaves, Golden Kroeung, Coconut Cream, Red Chili',
    taste_km: 'រសជាតិផ្អែមស្រទន់ឈ្ងុយខ្ទិះដូង មិនហឹរ ពិសាជាមួយបាយម្លិះក្តៅៗ',
    taste_en: 'Silky, aromatic coconut curry, harmoniously enjoyed with warm jasmine rice'
  },
  {
    id: 2,
    chapter_km: 'ជំពូកទី ២',
    chapter_en: 'Chapter II',
    name_km: 'សាច់ឆាលោកលាក់បែបខ្មែរដើម',
    name_en: 'Traditional Khmer Beef Lok Lak',
    category_km: 'ម្ហូបឆាពេញនិយមខ្ពស់',
    category_en: 'Beloved Cambodian Stir-Fry',
    image: '/heritage/heritage-2.jpg',
    story_km: 'លោកលាក់ ជាមុខម្ហូបឆាសាច់គោដ៏ពេញនិយមបំផុតទូទាំងប្រទេសកម្ពុជា។ សាច់គោខ្មែរផុយស្រួយកាត់ជាបន្ទះ ឬដុំតូចៗ ឆាជាមួយខ្ទឹមស ទឹកប្រេងខ្យង និងម្រេចកំពតលើភ្លើងក្តៅគគុក រួចរៀបពីលើសាឡាដស្រស់ ប៉េងប៉ោះ និងខ្ទឹមបារាំង។ អាថ៌កំបាំងដែលមិនអាចខ្វះបាន គឺទឹកជ្រលក់ «អំបិលម្រេចកំពតក្រូចឆ្មា» ផ្តល់នូវរសជាតិជូរប្រៃហឹរឈ្ងុយដិតដល់ក្រអៅបេះដូង។',
    story_en: 'Beef Lok Lak is Cambodia\'s iconic stir-fry. Tender marinated beef cubes seared over high flame with garlic and oyster sauce, plated over crisp lettuce, cucumber, and tomatoes, served with the world-famous Kampot pepper and lime dipping sauce.',
    ingredients_km: 'សាច់គោខ្មែរផុយ, ម្រេចកំពតភូមិសាស្ត្រ, ទឹកក្រូចឆ្មាស្រស់, សាឡាដ & ប៉េងប៉ោះស្រស់',
    ingredients_en: 'Tender Cambodian Beef, Kampot Black Pepper, Fresh Key Lime, Garden Salad & Tomatoes',
    taste_km: 'សាច់គោផ្អែមផុយ ជ្រលក់ទឹកម្រេចក្រូចឆ្មាហឹរស្រទន់ជូរដិត',
    taste_en: 'Juicy, savory beef balanced by zesty peppery citrus dip'
  },
  {
    id: 3,
    chapter_km: 'ជំពូកទី ៣',
    chapter_en: 'Chapter III',
    name_km: 'ទឹកគ្រឿងបុរាណ និងអន្លក់បន្លែស្រែ',
    name_en: 'Traditional Teuk Kroeung with Fresh Greens',
    category_km: 'ព្រលឹងម្ហូបស្រុកស្រែ',
    category_en: 'Soul of Cambodian Countryside',
    image: '/heritage/heritage-3.jpg',
    story_km: 'ទឹកគ្រឿង ត្រូវបានគេចាត់ទុកជាព្រលឹងនៃម្ហូបស្រុកស្រែខ្មែរ។ សាច់ត្រីរ៉ស់ស្ងោរបុកឱ្យម៉ដ្ឋជាមួយប្រហុកសាច់ ខ្ទឹមស ខ្ទឹមក្រហមដុត និងម្ទេស បន្ថែមទឹកសម្លត្រីឱ្យរាវល្មម។ ទឹកគ្រឿងតែងតែទទួលទានជាមួយអន្លក់បន្លែខ្ចីៗស្រស់ៗរាប់មុខដូចជា ផ្កាស្នោ ត្រយូងចេក ត្រសក់ ពពាយ និងស្ពៃក្តោប ដែលជាទម្លាប់ទទួលទានអាហារបែបសុខភាពធម្មជាតិរបស់ដូនតាខ្មែរ។',
    story_en: 'Teuk Kroeung is the quintessential everyday dish of Cambodia. Steamed freshwater fish is pounded with roasted garlic, shallots, and fragrant prahok, served with an abundant platter of fresh raw, blanched, and pickled local greens and herbs.',
    ingredients_km: 'សាច់ត្រីស្ងោរបុក, ប្រហុកសាច់ឈ្ងុយ, អន្លក់ផ្កាស្នោ & ត្រយូងចេក, ម្ទេស & ខ្ទឹមដុត',
    ingredients_en: 'Pounded Steamed Fish, Artisanal Prahok, Sesbania Flowers, Banana Blossom, Roasted Aromatics',
    taste_km: 'រសជាតិជូរអែម ដិតក្លិនប្រហុកឈ្ងុយ ស្រស់ស្រាយជាមួយបន្លែស្រែ',
    taste_en: 'Savory, umami-rich dip elevated by crisp, refreshing farm vegetables'
  },
  {
    id: 4,
    chapter_km: 'ជំពូកទី ៤',
    chapter_en: 'Chapter IV',
    name_km: 'មាន់ដុតស្រែអំបិលម្ទេសស្លឹកក្រូចសើច',
    name_en: 'Khmer Roasted Village Chicken',
    category_km: 'ម្ហូបពិសេសក្នុងពិធីបុណ្យ',
    category_en: 'Festive Charcoal Roast',
    image: '/heritage/heritage-4.jpg',
    story_km: 'មាន់ស្រែដុត ជាមុខម្ហូបប្រពៃណីដែលខ្មែរតែងតែធ្វើក្នុងឱកាសជួបជុំគ្រួសារ និងពិធីបុណ្យជាតិ។ មាន់ស្រែធម្មជាតិតាមភូមិ ប្រឡាក់គ្រឿងស្លឹកក្រូចសើច ខ្ទឹមស និងប្រេងល្ង រួចដុតលើរងើកធ្យូងរហូតដល់ស្បែកឡើងពណ៌មាសក្រៀមស្រួយ តែសាច់ខាងក្នុងនៅតែទន់ផ្អែមស្រស់។ ញ៉ាំជ្រលក់ជាមួយទឹកត្រីកោះកុង ឬអំបិលម្ទេសក្រូចឆ្មា។',
    story_en: 'Free-range village chicken marinated in crushed kaffir lime leaves, garlic, lemongrass, and sesame oil, then slowly roasted over glowing charcoal until the skin turns golden and crispy while keeping the meat succulent and sweet.',
    ingredients_km: 'មាន់ស្រែរត់តាមភូមិ, ស្លឹកក្រូចសើចបុក, រងើកធ្យូងឈើធម្មជាតិ, អំបិលម្ទេសក្រូចឆ្មា',
    ingredients_en: 'Free-Range Village Chicken, Kaffir Lime Leaves, Natural Hardwood Charcoal, Lime Chili Salt',
    taste_km: 'ស្បែកក្រៀមស្រួយ ក្លិនផ្សែងធ្យូងឈ្ងុយ សាច់ផ្អែមធម្មជាតិ',
    taste_en: 'Crispy skin, smokey aroma, wonderfully juicy and savory'
  },
  {
    id: 5,
    chapter_km: 'ជំពូកទី ៥',
    chapter_en: 'Chapter V',
    name_km: 'សាច់គោអាំងទឹកប្រហុកគល់ស្លឹកគ្រៃ',
    name_en: 'Charcoal Grilled Beef with Prahok Dip',
    category_km: 'ម្ហូបអាំងពិសេសខ្មែរ',
    category_en: 'Iconic Khmer Charcoal Grill',
    image: '/heritage/heritage-5.jpg',
    story_km: 'សាច់គោអាំង ជ្រលក់ជាមួយទឹកប្រហុក គឺជាបទពិសោធន៍រសជាតិដ៏អស្ចារ្យបំផុតរបស់ម្ហូបខ្មែរ។ សាច់គោបន្ទះជាប់ខ្លាញ់តិចៗប្រឡាក់អាំងឱ្យឆ្អិនល្មម ក្លិនឈ្ងុយសាយភាយ ជ្រលក់ក្នុងទឹកប្រហុកដែលដាំឆ្អិនជាមួយគល់ស្លឹកគ្រៃហាន់ល្អិត ម្ទេស ស្លឹកក្រូចសើច និងទឹកក្រូចឆ្មា ញ៉ាំផ្ទាប់ជាមួយចេកខ្ចី និងម្កាក់ស្រស់។',
    story_en: 'Thin tender cuts of Cambodian beef grilled over charcoal to smoky perfection, paired with Teuk Prahok—a pungent, complex dipping sauce made with fermented fish, finely shaved lemongrass, kaffir lime, chili, and lime juice.',
    ingredients_km: 'សាច់គោអាំងធ្យូង, ប្រហុកដាំគល់ស្លឹកគ្រៃ, ផ្លែចេកខ្ចី & ម្កាក់, ស្លឹកជីរគ្រប់មុខ',
    ingredients_en: 'Charbroiled Beef, Lemongrass Prahok Dip, Green Banana & Hog Plum, Assorted Khmer Herbs',
    taste_km: 'ក្លិនឈ្ងុយសាច់អាំងធ្យូង រសជាតិទឹកប្រហុកហឹរជូរដិតដល់បេះដូង',
    taste_en: 'Smokey beef slices with intense, tangy, savory prahok lemongrass punch'
  },
  {
    id: 6,
    chapter_km: 'ជំពូកទី ៦',
    chapter_en: 'Chapter VI',
    name_km: 'សម្លម្ជូរគ្រាក់ខ្មែរបុរាណ',
    name_en: 'Traditional Khmer Sour Kroeung Curry',
    category_km: 'សម្លប្រពៃណីខ្មែរ',
    category_en: 'Traditional Hearth Stew',
    image: '/heritage/heritage-6.jpg',
    story_km: 'សម្លម្ជូរគ្រាក់ ជាសម្លខ្មែរដែលមានលក្ខណៈពិសេសខុសពីសម្លម្ជូរទូទៅ ដោយសារទឹកសម្លមានភាពខាប់ដិតប្រហាក់ប្រហែលនឹងការី។ ក្បួនសម្លបុរាណនេះប្រើប្រាស់គ្រឿងបុកលឿងលាយប្រហុកសាច់ ឆាជាមួយសាច់គោ ឬត្រីឱ្យឈ្ងុយ រួចដាក់អំពិលទុំ និងត្រកួនខ្ចីៗ ឬផ្លែត្រប់ ផ្តល់នូវរសជាតិជូរផ្អែមមុតស្រាល។',
    story_en: 'Somlaw Mjou Kroeung is a rich, thick, aromatic sour curry unique to Cambodia. Unlike clear broths, this hearty stew combines heavy yellow kroeung paste, tamarind pulp, tender beef, and morning glory for a comforting balance of sour and savory.',
    ingredients_km: 'គ្រឿងបុកលឿងប្រពៃណី, អំពិលទុំធម្មជាតិ, សាច់គោជាប់ខ្លាញ់, ត្រកួនស្រស់ខ្ចី',
    ingredients_en: 'Yellow Kroeung Paste, Ripe Tamarind, Tender Beef Strips, Water Spinach',
    taste_km: 'ទឹកសម្លខាប់ឈ្ងុយ ជូរអែមដិតល្មម ពិសាជាមួយបាយសក្តៅៗ',
    taste_en: 'Rich, thick, sweet-sour herbal broth with comforting warmth'
  },
  {
    id: 7,
    chapter_km: 'ជំពូកទី ៧',
    chapter_en: 'Chapter VII',
    name_km: 'ត្រីងៀតបំពងបាយស និងឪឡឹកត្រជាក់',
    name_en: 'Sun-Dried Fish with Jasmine Rice & Watermelon',
    category_km: 'អាហារប្រចាំរដូវក្តៅខ្មែរ',
    category_en: 'Summer Heritage Comfort Food',
    image: '/heritage/heritage-7.webp',
    story_km: 'ត្រីងៀតឪឡឹក ជាមុខម្ហូបដ៏សាមញ្ញតែបង្កប់នូវទស្សនវិជ្ជាអាហារូបត្ថម្ភដ៏ជ្រាលជ្រៅរបស់ដូនតាខ្មែរ។ ត្រីងៀតប្រៃស្រាលហាលថ្ងៃធម្មជាតិ បំពងឱ្យក្រៀមស្រួយ ទទួលទានជាមួយបាយសក្ដៅៗ និងចំណិតឪឡឹកត្រជាក់ស្រឹប។ ជាតិប្រៃស្រួយនៃត្រីងៀត និងជាតិផ្អែមត្រជាក់នៃឪឡឹក ជួយបំបាត់ការស្រេកទឹក និងកម្តៅក្នុងខ្លួនយ៉ាងអស្ចារ្យ។',
    story_en: 'A genius summer comfort combination developed by Cambodian ancestors. Salted, sun-dried river fish pan-fried until crisp, enjoyed alongside warm jasmine rice and chilled sweet watermelon slices to beat tropical heat.',
    ingredients_km: 'ត្រីងៀតស្រែប្រៃស្រាល, បាយអង្ករផ្កាម្លិះ, ផ្លែឪឡឹកក្រហមផ្អែម, ខ្លាញ់ជ្រូកបំពង',
    ingredients_en: 'Sun-Dried Salted Fish, Jasmine Rice, Sweet Chilled Watermelon, Crispy Shallots',
    taste_km: 'ប្រៃស្រួយឈ្ងុយ ផ្អែមត្រជាក់ស្រស់ថ្លា រសជាតិប្រពៃណីពិតៗ',
    taste_en: 'Crispy salted savory fish juxtaposed with juicy, sweet chilled watermelon'
  },
  {
    id: 8,
    chapter_km: 'ជំពូកទី ៨',
    chapter_en: 'Chapter VIII',
    name_km: 'សម្លម្ជូរព្រលិតត្រីស្រស់បឹងទន្លេសាប',
    name_en: 'Lotus Stem & Lake Fish Sour Soup',
    category_km: 'សម្លទឹកថ្លាធម្មជាតិ',
    category_en: 'Clear Lake Herb Soup',
    image: '/heritage/heritage-8.jpg',
    story_km: 'ព្រលិត ជាបន្លែទឹកធម្មជាតិដុះក្នុងបឹងបួរ និងវាលស្រែខ្មែរ។ សម្លម្ជូរព្រលិតត្រីស្រស់ ជាម្ហូបទឹកថ្លាដែលដូនតាខ្មែរនិយមស្លពិសានៅពេលល្ងាច។ ព្រលិតស្រួយស្រស់ៗ ស្លជាមួយត្រីទន្លេសាប និងស្លឹកម្ជូរដើម បង្កើតបានជាទឹកសម្លថ្លាឈ្វេង រសជាតិជូរស្រាល ផ្អែមត្រជាក់ និងងាយស្រួលរំលាយអាហារ។',
    story_en: 'Water lily stems harvested from Tonle Sap Lake simmered gently with fresh river fish, tamarind, and fragrant lemon basil. The clear broth highlights the crisp crunch of water lily stems and clean natural sweetness of fresh fish.',
    ingredients_km: 'ទងព្រលិតបឹងធម្មជាតិ, ត្រីស្រស់បឹងទន្លេសាប, ស្លឹកម្ជូរ & ស្លឹកកញ្ឆែត, ម្ទេសស្រស់',
    ingredients_en: 'Fresh Water Lily Stems, Lake River Fish, Sour Herb Leaves, Fresh Bird Chili',
    taste_km: 'ទឹកសម្លថ្លាជូរស្រាល ព្រលិតស្រួយស្រស់ ក្លិនក្រអូបស្លឹកម្ជូរ',
    taste_en: 'Light, revitalizing clear soup with crisp lotus stems and tender fish'
  },
  {
    id: 9,
    chapter_km: 'ជំពូកទី ៩',
    chapter_en: 'Chapter IX',
    name_km: 'ងៀតក្របីខ្មែរបុរាណជ្រលក់ទឹកអំពិលទុំ',
    name_en: 'Sun-Dried Water Buffalo Jerky',
    category_km: 'ក្បួនរក្សាអាហារបុរាណ',
    category_en: 'Ancient Preserved Meat Craft',
    image: '/heritage/heritage-9.jpg',
    story_km: 'ងៀតក្របី ជាក្បួនសិល្បៈនៃការរក្សាទុកសាច់បុរាណរបស់ប្រជាជនខ្មែរតាំងពីរាប់រយឆ្នាំមុន។ សាច់ក្របីបន្ទះប្រឡាក់ជាមួយស្ករត្នោតធម្មជាតិ អំបិល ខ្ទឹមស និងម្រេចខ្មៅ រួចហាលថ្ងៃឱ្យស្ងួតល្អ។ ពេលយកមកអាំងលើធ្យូងភ្លើង ឬបំពង សាច់នឹងឡើងក្រហមឈ្ងុយ ទំពាទៅមានជាតិផ្អែមស្វិតល្មម ជ្រលក់ទឹកអំពិលទុំម្ទេសហឹរ។',
    story_en: 'A centuries-old preservation craft passed down through generations. Slices of Cambodian water buffalo seasoned with Kampot black pepper, palm sugar, and garlic, then sun-cured. Charbroiled over embers and served with sweet-tangy tamarind chili dip.',
    ingredients_km: 'សាច់ក្របីខ្មែរប្រឡាក់ស្ករត្នោត, ម្រេចខ្មៅកំពត, ទឹកជ្រលក់អំពិលទុំ, ខ្ទឹមសដុត',
    ingredients_en: 'Sun-Cured Buffalo Meat, Kampot Black Pepper, Ripe Tamarind Sauce, Roasted Garlic',
    taste_km: 'ស្វិតទន់ផ្អែមសាច់ ឈ្ងុយស្ករត្នោត ជ្រលក់ទឹកអំពិលទុំជូរអែម',
    taste_en: 'Chewy, intensely flavorful cured jerky with sweet-sour tamarind dip'
  },
  {
    id: 10,
    chapter_km: 'ជំពូកទី ១០',
    chapter_en: 'Chapter X',
    name_km: 'តែស្លឹកគ្រៃទឹកឃ្មុំព្រៃ និងក្រូចឆ្មាស្រស់',
    name_en: 'Wild Honey & Lemongrass Herbal Tea',
    category_km: 'ភេសជ្ជៈឱសថបុរាណ',
    category_en: 'Royal Herbal Elixir',
    image: '/heritage/heritage-10.jpg',
    story_km: 'តែគល់ស្លឹកគ្រៃ ជាភេសជ្ជៈសុខភាពបុរាណដែលប្រជាជនខ្មែរតែងឆុងទទួលទានដើម្បីបណ្តេញជាតិពុល និងសម្រួលអារម្មណ៍។ គល់ស្លឹកគ្រៃសរីរាង្គដំឱ្យបែកក្លិន ឆុងក្នុងទឹកពុះ បន្ថែមទឹកឃ្មុំព្រៃធម្មជាតិសុទ្ធពីព្រៃភ្នំ និងច្របាច់ក្រូចឆ្មាស្រស់។ ផ្តល់នូវក្លិនក្រអូបប្រហើរ រសជាតិជូរផ្អែមស្រទន់ ជួយឱ្យរាងកាយមានថាមពលស្រស់ថ្លា។',
    story_en: 'A soothing traditional Khmer wellness elixir. Crushed organic lemongrass stalks steeped in hot spring water, sweetened with raw wild forest honey, and finished with freshly squeezed lime. Celebrated for its calming aroma and digestive benefits.',
    ingredients_km: 'គល់ស្លឹកគ្រៃសរីរាង្គដំ, ទឹកឃ្មុំព្រៃធម្មជាតិសុទ្ធ, ក្រូចឆ្មាស្រស់, ស្លឹកជីរអង្កាម',
    ingredients_en: 'Crushed Lemongrass, Pure Wild Forest Honey, Fresh Key Lime, Fresh Mint Leaves',
    taste_km: 'ក្រអូបប្រហើរគល់ស្លឹកគ្រៃ ផ្អែមស្រទន់ទឹកឃ្មុំព្រៃ ជូរស្រាលស្រស់ស្រាយ',
    taste_en: 'Fragrant, mildly sweet, citrusy herbal infusion for body and soul'
  }
];

export const KhmerHeritageBook = () => {
  const { language } = useLanguage();
  const isKm = language === 'km';

  const [currentSpread, setCurrentSpread] = useState(0); // 0 to 9
  const [flipState, setFlipState] = useState(null); // { direction: 'next' | 'prev', from: number, to: number } | null

  // Audio sound effects for page flipping (សំឡេងត្រឡប់សៀវភៅពិតៗ ២ ប្រភេទ)
  const forwardAudioRef = useRef(null);
  const backwardAudioRef = useRef(null);
  const audioCtxRef = useRef(null);

  useEffect(() => {
    try {
      forwardAudioRef.current = new Audio('/sounds/page-flip-forward.wav');
      backwardAudioRef.current = new Audio('/sounds/page-flip-backward.wav');
      forwardAudioRef.current.volume = 0.85;
      backwardAudioRef.current.volume = 0.85;
      forwardAudioRef.current.preload = 'auto';
      backwardAudioRef.current.preload = 'auto';
    } catch {
      // Handled by Web Audio API fallback
    }
  }, []);

  // Web Audio API Synthesizer (Instant acoustic paper simulation fallback)
  const synthesizePageTurn = (direction = 'forward') => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }

      const duration = direction === 'forward' ? 0.35 : 0.4;
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);

      // Pink-filtered noise for soft organic paper feel
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555;
        b1 = 0.99332 * b1 + white * 0.0750;
        b2 = 0.96900 * b2 + white * 0.1538;
        data[i] = (b0 + b1 + b2 + white * 0.5) * 0.2;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.8;

      const now = ctx.currentTime;
      if (direction === 'forward') {
        filter.frequency.setValueAtTime(800, now);
        filter.frequency.exponentialRampToValueAtTime(2400, now + duration * 0.55);
        filter.frequency.exponentialRampToValueAtTime(1100, now + duration);
      } else {
        filter.frequency.setValueAtTime(2200, now);
        filter.frequency.exponentialRampToValueAtTime(1200, now + duration * 0.5);
        filter.frequency.exponentialRampToValueAtTime(800, now + duration);
      }

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.35, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.01, now + duration);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      noise.start(now);
      noise.stop(now + duration);
    } catch {
      // Audio ignored if blocked by user settings
    }
  };

  const playPageSound = (direction = 'forward') => {
    try {
      const audio = direction === 'forward' ? forwardAudioRef.current : backwardAudioRef.current;
      if (audio) {
        audio.currentTime = 0;
        const playPromise = audio.play();
        if (playPromise !== undefined) {
          playPromise.catch(() => {
            synthesizePageTurn(direction);
          });
        }
        return;
      }
    } catch {
      // Proceed to fallback
    }
    synthesizePageTurn(direction);
  };

  // Touch and drag swipe state
  const touchStartXRef = useRef(0);
  const touchStartYRef = useRef(0);
  const isDraggingRef = useRef(false);

  const totalSpreads = HERITAGE_STORIES.length;

  const flipToNext = () => {
    if (flipState) return;
    playPageSound('forward');
    const nextSpread = (currentSpread + 1) % totalSpreads;
    setFlipState({ direction: 'next', from: currentSpread, to: nextSpread });
    setTimeout(() => {
      setCurrentSpread(nextSpread);
      setFlipState(null);
    }, 700);
  };

  const flipToPrev = () => {
    if (flipState) return;
    playPageSound('backward');
    const prevSpread = (currentSpread - 1 + totalSpreads) % totalSpreads;
    setFlipState({ direction: 'prev', from: currentSpread, to: prevSpread });
    setTimeout(() => {
      setCurrentSpread(prevSpread);
      setFlipState(null);
    }, 700);
  };

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'ArrowRight') flipToNext();
      if (e.key === 'ArrowLeft') flipToPrev();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentSpread, flipState]);

  // Touch handlers for natural swiping / dragging like a real book
  const handleTouchStart = (e) => {
    touchStartXRef.current = e.touches[0].clientX;
    touchStartYRef.current = e.touches[0].clientY;
    isDraggingRef.current = true;
  };

  const handleTouchEnd = (e) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    const deltaX = e.changedTouches[0].clientX - touchStartXRef.current;
    const deltaY = e.changedTouches[0].clientY - touchStartYRef.current;

    // Only swipe if horizontal drag is dominant
    if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 40) {
      if (deltaX < 0) {
        // Drag from right to left -> Next Page!
        flipToNext();
      } else {
        // Drag from left to right -> Prev Page!
        flipToPrev();
      }
    }
  };

  // Mouse drag handlers for desktop
  const handleMouseDown = (e) => {
    touchStartXRef.current = e.clientX;
    touchStartYRef.current = e.clientY;
    isDraggingRef.current = true;
  };

  const handleMouseUp = (e) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    const deltaX = e.clientX - touchStartXRef.current;
    const deltaY = e.clientY - touchStartYRef.current;

    if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 50) {
      if (deltaX < 0) {
        flipToNext();
      } else {
        flipToPrev();
      }
    }
  };

  // Render Left Page Content (Photograph + Caption)
  const renderLeftPage = (story, pageNum) => (
    <div className="book-leaf-content book-leaf-content--left">
      <div className="book-leaf__header">
        <span className="book-leaf__header-text">
          {isKm ? story.category_km : story.category_en}
        </span>
        <span className="book-leaf__header-ornament">❖</span>
      </div>

      <div className="book-leaf__photo-plate">
        <span className="book-leaf__corner book-leaf__corner--tl" />
        <span className="book-leaf__corner book-leaf__corner--tr" />
        <span className="book-leaf__corner book-leaf__corner--bl" />
        <span className="book-leaf__corner book-leaf__corner--br" />

        <img
          src={story.image}
          alt={isKm ? story.name_km : story.name_en}
          className="book-leaf__photo"
          onError={(e) => {
            e.target.onerror = null;
            e.target.src = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80';
          }}
        />
      </div>

      <div className="book-leaf__caption">
        <div className="book-leaf__flourish">❦ ──────── ❦</div>
        <div className="book-leaf__caption-title">
          {isKm ? story.name_km : story.name_en}
        </div>
      </div>

      <div className="book-leaf__footer book-leaf__footer--left">
        <span className="book-leaf__page-num">{pageNum}</span>
      </div>
    </div>
  );

  // Render Right Page Content (Story Narrative + Ingredients)
  const renderRightPage = (story, pageNum) => {
    const fullText = isKm ? story.story_km : story.story_en;
    // Extract complete first word cleanly without breaking Khmer clusters
    const firstSpaceIdx = fullText.search(/\s/);
    const firstWord = firstSpaceIdx > -1 ? fullText.slice(0, firstSpaceIdx) : fullText;
    const remainingText = firstSpaceIdx > -1 ? fullText.slice(firstSpaceIdx) : '';

    return (
      <div className="book-leaf-content book-leaf-content--right">
        <div className="book-leaf__body">
          <h3 className="book-leaf__title">
            {isKm ? story.name_km : story.name_en}
          </h3>
          <div className="book-leaf__subtitle">
            {isKm ? story.name_en : story.name_km}
          </div>

          <div className="book-leaf__prose">
            <span className="book-leaf__lead-word">{firstWord}</span>
            {remainingText}
          </div>

          <div className="book-leaf__notes">
            <div className="book-leaf__note-line">
              <span className="book-leaf__note-label">{isKm ? '• គ្រឿងផ្សំ៖ ' : '• Ingredients: '}</span>
              <span className="book-leaf__note-val">{isKm ? story.ingredients_km : story.ingredients_en}</span>
            </div>
            <div className="book-leaf__note-line" style={{ marginTop: '6px' }}>
              <span className="book-leaf__note-label">{isKm ? '• រសជាតិ៖ ' : '• Flavor: '}</span>
              <span className="book-leaf__note-val">{isKm ? story.taste_km : story.taste_en}</span>
            </div>
          </div>
        </div>

        <div className="book-leaf__footer book-leaf__footer--right">
          <span className="book-leaf__page-num">{pageNum}</span>
        </div>
      </div>
    );
  };

  // Active Stories
  const currentStory = HERITAGE_STORIES[currentSpread];
  const targetStory = flipState ? HERITAGE_STORIES[flipState.to] : null;

  // Real Book Physics: Dynamic Stack Thickness (ធម្មជាតិសៀវភៅពិត)
  // 10 chapters (20 pages). As user turns forward, left stack increases, right stack decreases!
  const leftSheetCount = Math.round((currentSpread / (totalSpreads - 1)) * 5);
  const rightSheetCount = 5 - leftSheetCount;

  return (
    <div className="physical-book-wrapper">
      {/* 3D Book Container */}
      <div
        className="physical-book"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
      >
        {/* Dynamic Left Paper Stack (កម្រាស់សន្លឹកខាងឆ្វេង - កើនឡើងពេលបើកទំព័រទៅមុខ) */}
        <div className="physical-book__edge-stack physical-book__edge-stack--left" aria-hidden="true">
          {Array.from({ length: leftSheetCount }).map((_, i) => (
            <div
              key={`left-sheet-${i}`}
              className="physical-book__edge-sheet"
              style={{
                left: `-${(i + 1) * 3}px`,
                zIndex: 5 - i,
              }}
            />
          ))}
        </div>

        {/* Dynamic Right Paper Stack (កម្រាស់សន្លឹកខាងស្ដាំ - បន្ថយពេលបើកទំព័រទៅមុខ) */}
        <div className="physical-book__edge-stack physical-book__edge-stack--right" aria-hidden="true">
          {Array.from({ length: rightSheetCount }).map((_, i) => (
            <div
              key={`right-sheet-${i}`}
              className="physical-book__edge-sheet"
              style={{
                right: `-${(i + 1) * 3}px`,
                zIndex: 5 - i,
              }}
            />
          ))}
        </div>

        {/* Clean Natural Center Seam (ទទេស្អាតធម្មជាតិ) */}
        <div className="physical-book__seam" />

        {/* ========================================================
            STATIC BASE PAGES (Lying flat on the book)
            ======================================================== */}
        <div
          className="physical-book__side physical-book__side--left"
          onClick={flipToPrev}
          title={isKm ? 'ចុច ឬអូសទៅស្តាំដើម្បីត្រឡប់ថយក្រោយ' : 'Click or swipe right to turn back'}
        >
          {/* If flipping PREV, base left shows target story waiting beneath */}
          {flipState?.direction === 'prev'
            ? renderLeftPage(targetStory, flipState.to * 2 + 1)
            : renderLeftPage(currentStory, currentSpread * 2 + 1)}
        </div>

        <div
          className="physical-book__side physical-book__side--right"
          onClick={flipToNext}
          title={isKm ? 'ចុច ឬអូសទៅឆ្វេងដើម្បីត្រឡប់ទំព័របន្ទាប់' : 'Click or swipe left to turn next'}
        >
          {/* If flipping NEXT, base right shows target story waiting beneath */}
          {flipState?.direction === 'next'
            ? renderRightPage(targetStory, flipState.to * 2 + 2)
            : renderRightPage(currentStory, currentSpread * 2 + 2)}
        </div>

        {/* ========================================================
            DYNAMIC 3D FLIPPING LEAF (The physical sheet rotating 180deg)
            ======================================================== */}
        {flipState?.direction === 'next' && (
          <div className="physical-book__flipper physical-book__flipper--next">
            {/* Front of the flipping page: Current Right Page (lifts off right side) */}
            <div className="physical-book__flipper-face physical-book__flipper-face--front">
              {renderRightPage(currentStory, currentSpread * 2 + 2)}
              {/* Dynamic shadow gradient as page arches into the light */}
              <div className="physical-book__flipper-shadow physical-book__flipper-shadow--front" />
            </div>

            {/* Back of the flipping page: Next Left Page (lands on left side) */}
            <div className="physical-book__flipper-face physical-book__flipper-face--back">
              {renderLeftPage(targetStory, flipState.to * 2 + 1)}
              {/* Shadow gradient when landing */}
              <div className="physical-book__flipper-shadow physical-book__flipper-shadow--back" />
            </div>
          </div>
        )}

        {flipState?.direction === 'prev' && (
          <div className="physical-book__flipper physical-book__flipper--prev">
            {/* Front of the flipping page: Current Left Page (lifts off left side) */}
            <div className="physical-book__flipper-face physical-book__flipper-face--front">
              {renderLeftPage(currentStory, currentSpread * 2 + 1)}
              <div className="physical-book__flipper-shadow physical-book__flipper-shadow--front" />
            </div>

            {/* Back of the flipping page: Target Right Page (lands on right side) */}
            <div className="physical-book__flipper-face physical-book__flipper-face--back">
              {renderRightPage(targetStory, flipState.to * 2 + 2)}
              <div className="physical-book__flipper-shadow physical-book__flipper-shadow--back" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
