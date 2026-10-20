import 'package:flutter/material.dart';
import 'core/responsive.dart';
import 'core/theme.dart';
import 'presentation/screens/contractor_contact_screen.dart';
import 'presentation/screens/history_screen.dart';
import 'presentation/screens/insulation_calculator_screen.dart';
import 'presentation/screens/settings_screen.dart';
import 'presentation/screens/splash_screen.dart';

void main() {
  runApp(const InsulationCalculatorApp());
}

class InsulationCalculatorApp extends StatefulWidget {
  const InsulationCalculatorApp({super.key});

  @override
  State<InsulationCalculatorApp> createState() => _InsulationCalculatorAppState();
}

class _InsulationCalculatorAppState extends State<InsulationCalculatorApp> {
  int _currentIndex = 0;
  bool _showSplash = true;
  final List<CalculationHistoryEntry> _history = [];

  void _addHistoryQuote(Map<String, String> data) {
    setState(() {
      _history.insert(
        0,
        CalculationHistoryEntry(
          expression: data['title'] ?? 'Insulation Estimate',
          result: data['range'] ?? '',
          timestamp: DateTime.now(),
        ),
      );
    });
  }

  void _clearHistory() {
    setState(() {
      _history.clear();
    });
  }

  @override
  Widget build(BuildContext context) {
    final List<Widget> screens = [
      const InsulationCalculatorScreen(),
      const ContractorContactScreen(),
      const SettingsScreen(),
    ];

    return GestureDetector(
      onTap: () {
        FocusManager.instance.primaryFocus?.unfocus();
      },
      behavior: HitTestBehavior.translucent,
      child: MaterialApp(
        title: 'Insulation Calculator',
        debugShowCheckedModeBanner: false,
        theme: AppTheme.lightTheme,
        themeMode: ThemeMode.light,
        home: _showSplash
            ? SplashScreen(
                onInitializationComplete: () {
                  setState(() => _showSplash = false);
                },
              )
            : AdaptiveScaffold(
                selectedIndex: _currentIndex,
                onDestinationSelected: (index) => setState(() => _currentIndex = index),
                destinations: const [
                  AdaptiveDestination(
                    icon: Icons.calculate_outlined,
                    selectedIcon: Icons.calculate,
                    label: 'Estimator',
                  ),
                  AdaptiveDestination(
                    icon: Icons.support_agent_outlined,
                    selectedIcon: Icons.support_agent,
                    label: 'Advisors',
                  ),
                  AdaptiveDestination(
                    icon: Icons.settings_outlined,
                    selectedIcon: Icons.settings,
                    label: 'Settings',
                  ),
                ],
                body: IndexedStack(
                  index: _currentIndex,
                  children: screens,
                ),
              ),
      ),
    );
  }
}
