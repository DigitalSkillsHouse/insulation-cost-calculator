import 'package:flutter/material.dart';

class CalculationHistoryEntry {
  final String expression;
  final String result;
  final DateTime timestamp;

  CalculationHistoryEntry({
    required this.expression,
    required this.result,
    required this.timestamp,
  });
}

class HistoryScreen extends StatelessWidget {
  final List<CalculationHistoryEntry> history;
  final VoidCallback? onClearHistory;

  const HistoryScreen({
    super.key,
    required this.history,
    this.onClearHistory,
  });

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Calculation History'),
        actions: [
          if (history.isNotEmpty)
            IconButton(
              icon: const Icon(Icons.delete_outline),
              onPressed: onClearHistory,
              tooltip: 'Clear History',
            ),
        ],
      ),
      body: history.isEmpty
          ? Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(Icons.history, size: 64, color: Colors.grey.shade400),
                  const SizedBox(height: 16),
                  Text(
                    'No calculations yet',
                    style: TextStyle(fontSize: 16, color: Colors.grey.shade600),
                  ),
                ],
              ),
            )
          : ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: history.length,
              separatorBuilder: (_, __) => const Divider(),
              itemBuilder: (context, index) {
                final item = history[index];
                return ListTile(
                  title: Text(
                    item.expression,
                    style: TextStyle(color: Colors.grey.shade600, fontSize: 14),
                  ),
                  subtitle: Text(
                    '= ${item.result}',
                    style: const TextStyle(
                      fontSize: 20,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  trailing: Text(
                    '${item.timestamp.hour}:${item.timestamp.minute.toString().padLeft(2, '0')}',
                    style: TextStyle(color: Colors.grey.shade500, fontSize: 12),
                  ),
                );
              },
            ),
    );
  }
}
