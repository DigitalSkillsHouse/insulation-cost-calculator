import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:intl/intl.dart';

class InsulationItem {
  final String id;
  final String title;
  final String desc;
  final double low;
  final double high;

  const InsulationItem({
    required this.id,
    required this.title,
    required this.desc,
    required this.low,
    required this.high,
  });
}

class InsulationService {
  final String id;
  final String label;
  final String prompt;
  final List<InsulationItem> materials;

  const InsulationService({
    required this.id,
    required this.label,
    required this.prompt,
    required this.materials,
  });
}

class InsulationEstimateResult {
  final double low;
  final double high;
  final double typical;
  final double sqft;
  final double matLow;
  final double matHigh;
  final List<Map<String, dynamic>> addonLines;

  InsulationEstimateResult({
    required this.low,
    required this.high,
    required this.typical,
    required this.sqft,
    required this.matLow,
    required this.matHigh,
    required this.addonLines,
  });

  String get formattedRange =>
      '${NumberFormat.currency(symbol: '\$', decimalDigits: 0).format(low)} – ${NumberFormat.currency(symbol: '\$', decimalDigits: 0).format(high)}';

  String get formattedTypical =>
      NumberFormat.currency(symbol: '\$', decimalDigits: 0).format(typical);
}

class InsulationEngine {
  static const double minProjectCost = 650.0;

  static final Map<String, InsulationService> services = {
    'attic': const InsulationService(
      id: 'attic',
      label: 'Attic Insulation',
      prompt: 'Which residential attic material?',
      materials: [
        InsulationItem(id: 'fiberglass', title: 'Blown Fiberglass', desc: 'Budget-friendly blown fiber.', low: 1.00, high: 1.90),
        InsulationItem(id: 'cellulose', title: 'Blown Cellulose', desc: 'Recycled dense paper fiber.', low: 1.10, high: 2.00),
        InsulationItem(id: 'batt', title: 'Fiberglass Batt', desc: 'Standard framing insulation panels.', low: 0.90, high: 1.80),
      ],
    ),
    'spray': const InsulationService(
      id: 'spray',
      label: 'Spray Foam',
      prompt: 'Open-cell, closed-cell, or hybrid?',
      materials: [
        InsulationItem(id: 'open', title: 'Open-Cell', desc: 'Air seals and fills structures.', low: 1.80, high: 2.80),
        InsulationItem(id: 'hybrid', title: 'Hybrid (Flash & Batt)', desc: 'Closed-cell seal + fiberglass fill.', low: 2.20, high: 3.20),
        InsulationItem(id: 'closed', title: 'Closed-Cell', desc: 'High density and vapor block.', low: 2.80, high: 4.50),
      ],
    ),
    'blown': const InsulationService(
      id: 'blown',
      label: 'Blown-In Insulation',
      prompt: 'Which blown-in material?',
      materials: [
        InsulationItem(id: 'fiberglass', title: 'Blown Fiberglass', desc: 'Budget-friendly blown fiber.', low: 1.00, high: 1.90),
        InsulationItem(id: 'cellulose', title: 'Blown Cellulose', desc: 'Recycled dense paper fiber.', low: 1.10, high: 2.00),
      ],
    ),
    'commercial': const InsulationService(
      id: 'commercial',
      label: 'Commercial Insulation',
      prompt: 'Select commercial grade',
      materials: [
        InsulationItem(id: 'comm_standard', title: 'Standard Commercial', desc: 'Commercial-grade insulation material.', low: 2.20, high: 4.50),
      ],
    ),
  };

  static const Map<int, Map<String, dynamic>> climateZoneData = {
    1: {
      'name': 'Zone 1 — Very Hot',
      'code': 'R-30',
      'options': [
        {'rval': '30', 'mult': 1.00, 'desc': 'IECC code minimum.'},
        {'rval': '38', 'mult': 1.22, 'desc': 'ENERGY STAR recommended.'},
        {'rval': '49', 'mult': 1.50, 'desc': 'Maximum efficiency.'}
      ]
    },
    2: {
      'name': 'Zone 2 — Hot-Humid',
      'code': 'R-38',
      'options': [
        {'rval': '38', 'mult': 1.00, 'desc': 'IECC code minimum.'},
        {'rval': '49', 'mult': 1.22, 'desc': 'ENERGY STAR recommended.'},
        {'rval': '60', 'mult': 1.45, 'desc': 'Maximum efficiency.'}
      ]
    },
    3: {
      'name': 'Zone 3 — Warm',
      'code': 'R-38',
      'options': [
        {'rval': '38', 'mult': 1.00, 'desc': 'IECC code minimum.'},
        {'rval': '49', 'mult': 1.22, 'desc': 'ENERGY STAR recommended.'},
        {'rval': '60', 'mult': 1.45, 'desc': 'Maximum efficiency.'}
      ]
    },
    4: {
      'name': 'Zone 4 — Mixed',
      'code': 'R-49',
      'options': [
        {'rval': '38', 'mult': 0.85, 'desc': 'Below code — upgrade recommended.'},
        {'rval': '49', 'mult': 1.00, 'desc': 'IECC code minimum.'},
        {'rval': '60', 'mult': 1.22, 'desc': 'ENERGY STAR recommended.'}
      ]
    },
    5: {
      'name': 'Zone 5 — Cool',
      'code': 'R-49',
      'options': [
        {'rval': '49', 'mult': 1.00, 'desc': 'IECC code minimum.'},
        {'rval': '60', 'mult': 1.22, 'desc': 'ENERGY STAR recommended.'},
        {'rval': '70', 'mult': 1.45, 'desc': 'Maximum efficiency.'}
      ]
    },
    6: {
      'name': 'Zone 6 — Cold',
      'code': 'R-60',
      'options': [
        {'rval': '49', 'mult': 0.85, 'desc': 'Below code — upgrade recommended.'},
        {'rval': '60', 'mult': 1.00, 'desc': 'IECC code minimum.'},
        {'rval': '70', 'mult': 1.22, 'desc': 'ENERGY STAR recommended.'}
      ]
    },
    7: {
      'name': 'Zone 7 — Very Cold',
      'code': 'R-60',
      'options': [
        {'rval': '60', 'mult': 1.00, 'desc': 'IECC code minimum.'},
        {'rval': '70', 'mult': 1.22, 'desc': 'ENERGY STAR recommended.'},
        {'rval': '80', 'mult': 1.45, 'desc': 'Maximum efficiency.'}
      ]
    },
    8: {
      'name': 'Zone 8 — Subarctic',
      'code': 'R-60+',
      'options': [
        {'rval': '60', 'mult': 1.00, 'desc': 'Code baseline.'},
        {'rval': '70', 'mult': 1.22, 'desc': 'Recommended standard.'},
        {'rval': '80', 'mult': 1.45, 'desc': 'Maximum efficiency.'}
      ]
    }
  };

  static int detectZoneByZip(String zip) {
    if (zip.isEmpty) return 2;
    final prefix = zip.length >= 3 ? zip.substring(0, 3) : zip;
    const offlineMap = {
      // Zone 1
      "330": 1, "331": 1, "332": 1, "785": 1, "967": 1, "968": 1,
      // Zone 2
      "770": 2, "771": 2, "772": 2, "773": 2, "774": 2, "775": 2, "776": 2, "777": 2, "778": 2, "779": 2,
      "320": 2, "321": 2, "322": 2, "333": 2, "334": 2, "850": 2, "852": 2,
      // Zone 3
      "750": 3, "751": 3, "752": 3, "760": 3, "761": 3, "300": 3, "303": 3, "900": 3, "902": 3, "921": 3,
      // Zone 4
      "970": 4, "972": 4, "980": 4, "981": 4, "370": 4, "372": 4, "210": 4, "200": 4, "100": 4, "101": 4,
      // Zone 5
      "021": 5, "022": 5, "606": 5, "600": 5, "800": 5, "802": 5, "480": 5, "482": 5, "152": 5,
      // Zone 6
      "554": 6, "551": 6, "840": 6, "841": 6, "054": 6, "041": 6,
      // Zone 7
      "567": 7, "597": 7, "598": 7,
      // Zone 8
      "995": 8, "996": 8, "997": 8, "998": 8, "999": 8
    };
    if (offlineMap.containsKey(prefix)) return offlineMap[prefix]!;
    
    // Regional fallback by first digit
    if (zip.startsWith('99')) return 8;
    if (zip.startsWith('0')) return 5;
    if (zip.startsWith('1')) return 5;
    if (zip.startsWith('2')) return 4;
    if (zip.startsWith('3')) return 3;
    if (zip.startsWith('4')) return 5;
    if (zip.startsWith('5')) return 6;
    if (zip.startsWith('6')) return 5;
    if (zip.startsWith('7')) return 2;
    if (zip.startsWith('8')) return 5;
    if (zip.startsWith('9')) return 4;

    return 2;
  }

  static InsulationEstimateResult calculate({
    required String? serviceId,
    required String? materialId,
    required double sqft,
    required double currentMult, // none: 1.0, topup: 0.75, replace: 1.0
    required double accessMult,  // easy: 1.0, tight: 1.15
    required double rMult,       // R-38: 1.0, R-49: 1.22, R-60: 1.45
    required List<String> addons,
  }) {
    final svc = services[serviceId] ?? services['attic']!;
    final mat = svc.materials.firstWhere(
      (m) => m.id == materialId,
      orElse: () => svc.materials.first,
    );

    final factor = rMult * currentMult * accessMult;
    final matLow = sqft * mat.low * factor;
    final matHigh = sqft * mat.high * factor;

    double addonLow = 0.0;
    double addonHigh = 0.0;
    final List<Map<String, dynamic>> addonLines = [];

    if (addons.contains('removal')) {
      final l = sqft * 1.20;
      final h = sqft * 2.20;
      addonLow += l; addonHigh += h;
      addonLines.add({'label': 'Old insulation removal & sanitation', 'low': l, 'high': h});
    }
    if (addons.contains('airseal')) {
      final l = sqft * 0.35;
      final h = sqft * 0.75;
      addonLow += l; addonHigh += h;
      addonLines.add({'label': 'Attic air sealing & expanding foam', 'low': l, 'high': h});
    }
    if (addons.contains('radiant')) {
      final l = sqft * 0.75;
      final h = sqft * 1.25;
      addonLow += l; addonHigh += h;
      addonLines.add({'label': 'Radiant barrier foil / paint', 'low': l, 'high': h});
    }

    double low = matLow + addonLow;
    double high = matHigh + addonHigh;

    if (low < minProjectCost) {
      final spread = high - low;
      low = minProjectCost;
      high = low + (spread > 0 ? spread : 150.0);
    }

    return InsulationEstimateResult(
      low: low,
      high: high,
      typical: (low + high) / 2,
      sqft: sqft,
      matLow: matLow,
      matHigh: matHigh,
      addonLines: addonLines,
    );
  }

  static const String _leadsApiUrl =
      'https://insulationcostcalculator.com/api/leads?action=save_lead';

  static Future<bool> submitLeadToSupabase(Map<String, dynamic> rawPayload) async {
    try {
      final addonKeyLabels = {
        'removal': 'Old Insulation Removal',
        'airseal': 'Air Sealing',
        'radiant': 'Radiant Barrier',
      };

      final rawAddons = rawPayload['addons'];
      List<String> addonsList = <String>[];
      if (rawAddons is List && rawAddons.isNotEmpty) {
        addonsList = rawAddons
            .map((k) => addonKeyLabels[k.toString()] ?? k.toString())
            .toList();
      } else if (rawAddons is String &&
          rawAddons.isNotEmpty &&
          rawAddons != 'None') {
        addonsList = [rawAddons];
      }

      final intSqft = (rawPayload['sqft'] is num) ? (rawPayload['sqft'] as num).round() : 0;
      final name = (rawPayload['name'] ?? '').toString().trim();
      final phone = (rawPayload['phone'] ?? '').toString().trim();
      if (name.length < 2 || phone.replaceAll(RegExp(r'\D'), '').length < 7) {
        debugPrint('Lead API rejected locally: name/phone required');
        return false;
      }

      final cleanPayload = {
        'name': name,
        'phone': phone,
        'email': (rawPayload['email'] ?? '').toString().trim().isEmpty
            ? 'N/A'
            : rawPayload['email'].toString().trim(),
        'service': rawPayload['service']?.toString() ?? 'attic',
        'material': rawPayload['material']?.toString() ?? 'fiberglass',
        'sqft': intSqft,
        'rval': rawPayload['rval']?.toString() ?? 'R-38',
        'addons': addonsList,
        'est_range': rawPayload['est_range']?.toString() ?? '',
        'zip': rawPayload['zip']?.toString() ?? '77001',
        'source_page': 'Flutter Mobile App',
        'source_url': 'app://insulation-calculator',
      };

      final response = await http
          .post(
            Uri.parse(_leadsApiUrl),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode(cleanPayload),
          )
          .timeout(const Duration(seconds: 10));

      debugPrint('Lead API Response Status: ${response.statusCode}');
      if (response.statusCode < 200 || response.statusCode >= 300) {
        debugPrint('Lead API HTTP Error ${response.statusCode}: ${response.body}');
        return false;
      }
      final decoded = jsonDecode(response.body);
      if (decoded is Map && decoded['success'] == true) return true;
      debugPrint('Lead API logical failure: ${response.body}');
      return false;
    } catch (e) {
      debugPrint('Lead API exception: $e');
      return false;
    }
  }
}


