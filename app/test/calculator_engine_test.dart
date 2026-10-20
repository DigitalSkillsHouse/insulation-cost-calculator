import 'package:flutter_test/flutter_test.dart';
import 'package:insulation_calculator_app/domain/calculator_engine.dart';
import 'package:insulation_calculator_app/domain/insulation_engine.dart';

void main() {
  group('CalculatorEngine Tests', () {
    test('Basic Arithmetic Evaluation', () {
      final res = CalculatorEngine.evaluate('12 + 8 × 2');
      expect(res.isError, false);
      expect(res.result, '28');
    });

    test('Parenthetical Evaluation', () {
      final res = CalculatorEngine.evaluate('(12 + 8) × 2');
      expect(res.isError, false);
      expect(res.result, '40');
    });

    test('Percentage Evaluation', () {
      final res = CalculatorEngine.evaluate('50%');
      expect(res.isError, false);
      expect(res.result, '0.5');
    });

    test('Division by Zero Error Handling', () {
      final res = CalculatorEngine.evaluate('50 ÷ 0');
      expect(res.isError, true);
      expect(res.result, 'Error');
    });
  });

  group('InsulationEngine Tests', () {
    test('Standard Attic Estimate Calculation', () {
      final res = InsulationEngine.calculate(
        serviceId: 'attic',
        materialId: 'fiberglass',
        sqft: 1500,
        currentMult: 1.0,
        accessMult: 1.0,
        rMult: 1.0,
        addons: [],
      );

      expect(res.low, 1500.0);
      expect(res.high, 2850.0);
      expect(res.typical, 2175.0);
    });

    test('Minimum Project Floor \$650 Applied', () {
      final res = InsulationEngine.calculate(
        serviceId: 'attic',
        materialId: 'fiberglass',
        sqft: 100,
        currentMult: 1.0,
        accessMult: 1.0,
        rMult: 1.0,
        addons: [],
      );

      expect(res.low, 650.0);
      expect(res.high >= 650.0, true);
    });

    test('ZIP Code Climate Zone Detection', () {
      expect(InsulationEngine.detectZoneByZip('77001'), 2); // Houston (Zone 2)
      expect(InsulationEngine.detectZoneByZip('60601'), 5); // Chicago (Zone 5)
      expect(InsulationEngine.detectZoneByZip('99501'), 8); // Alaska (Zone 8)
      expect(InsulationEngine.detectZoneByZip('10001'), 4); // NY (Zone 4)
      expect(InsulationEngine.detectZoneByZip('02108'), 5); // Boston (Zone 5)
    });

    test('Invalid Service ID Null Safety Fallback', () {
      final res = InsulationEngine.calculate(
        serviceId: 'invalid_service_id',
        materialId: 'fiberglass',
        sqft: 1000,
        currentMult: 1.0,
        accessMult: 1.0,
        rMult: 1.0,
        addons: [],
      );
      expect(res.low > 0, true);
    });
  });
}
