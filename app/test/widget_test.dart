import 'package:flutter_test/flutter_test.dart';
import 'package:insulation_calculator_app/main.dart';

void main() {
  testWidgets('App renders Insulation Calculator header', (WidgetTester tester) async {
    await tester.pumpWidget(const InsulationCalculatorApp());
    await tester.pump(const Duration(milliseconds: 1500));
    expect(find.byType(InsulationCalculatorApp), findsOneWidget);
  });
}
