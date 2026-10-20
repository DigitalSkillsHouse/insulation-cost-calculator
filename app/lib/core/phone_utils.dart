import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

/// Global helper function to launch the device's phone dialer with a given number.
Future<void> makePhoneCall(String phoneNumber, {BuildContext? context}) async {
  final cleanNumber = phoneNumber.replaceAll(RegExp(r'[^\d+]'), '');
  final Uri phoneUri = Uri(scheme: 'tel', path: cleanNumber);

  try {
    if (await canLaunchUrl(phoneUri)) {
      await launchUrl(phoneUri);
    } else {
      await launchUrl(phoneUri, mode: LaunchMode.externalApplication);
    }
  } catch (e) {
    if (context != null && context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Could not open phone dialer for $phoneNumber'),
          backgroundColor: Colors.redAccent,
        ),
      );
    }
  }
}
