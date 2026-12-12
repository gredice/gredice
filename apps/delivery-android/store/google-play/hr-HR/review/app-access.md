# App access for Google Play

## Private setup before submitting for review

**Pending deployment and private provisioning.** Never use an ordinary production driver. It can receive unassigned orders across accounts. The restricted test account uses normal authentication and a read-only phone view. Verify both deployments, all reachable APIs and notification isolation before granting access. Keep this section out of the reviewer instructions.

Mark access as restricted. Use the private Play Console username and password fields for a dedicated reusable email and password. Never commit them or attach them to a report. Follow [Google’s sign-in guidance](https://support.google.com/googleplay/android-developer/answer/15748846). Verify access from a clean browser without personal OAuth, location restrictions, SMS, approval prompts or expiring one-time links.

1. Use an approved isolated provisioning process. Reserve a new immutable user ID `delivery-test-<lowercase UUID>` with role `driver` and only `<user ID>-account` as its membership. An ordinary sign-up or a matching email address is insufficient. Verify that every reachable phone surface and action is confined to synthetic data. A driver role alone does not demonstrate isolation. Stop if real customers, dispatch, messaging or fulfillment are reachable.
2. Assign active run `<user ID>-run` exclusively to this driver. Use the two public places and order in the [test projection](../../../../app/src/androidTest/assets/reviewer-route.json). For the test projection use one request per stop, contacts `Gredice test 1` and `Gredice test 2`, label `Test`, a non-dialable `-` phone placeholder, synthetic contents and no notes. Do not bypass validation or use a real number. Confirm pickups if required. Both deliveries must be pending, navigable and have estimates. Keep rerouting off. Do not copy fixture IDs or expiry times into live systems.
3. Check native access is enabled for the intended deployment. Test sign-in, pairing, the two rows in order and a second login after disconnect. Keep the run available throughout review. The test account must be unable to advance it. Confirm the reviewer can repeat the flow independently.
4. Check the restricted phone view, denied dashboard and native route together using the [reviewer verification procedure](../../../../../../docs/delivery-android-verification.md#reviewer-isolation). The disposable integration test is a recipe for a local drill only. Review credentials, the actual assigned run, Play installation and reviewer access still need independent verification. Never substitute a debug build or an in-app authentication bypass.

## English instructions for the reviewer

Install Gredice Dostava from the supplied Play track. Park before using the phone.

1. Tap **Poveži Android Auto** (connect Android Auto). Select **Email prijava** (email sign-in). Use the supplied email and password, then **Prijavi se** (sign in).
2. Tap **Poveži aplikaciju** (connect app). Allow the verified link to return to Gredice Dostava. The phone should say **Android Auto je povezan s vašim računom dostave.** Notification permission is optional.
3. Connect Android Auto or the Desktop Head Unit. Open **Gredice Dostava** in the car launcher. Expect **Dostava 1** at Zagrebački velesajam and **Dostava 2** at Park Maksimir. The first is marked **Trenutačna stanica** (current stop).
4. Select a row marked **Navigacija**. The default navigation app receives just that destination. Return via the car launcher or the optional **Otvori aktivnu rutu** shortcut if the host offers it. Navigation does not complete a delivery.
5. For the phone experience, tap **Otvori dostavu**. This read-only test account shows **Probna ruta** (test route) with the same two stops and sign-out. Operational driver accounts also have dispatch and delivery controls, which are disabled for this account. **Odspoji Android Auto** disconnects the companion separately from browser sign-out.

No purchase, mock location, customer contact or delivery confirmation is required.
