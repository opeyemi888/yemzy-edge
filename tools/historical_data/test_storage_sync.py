import unittest
from unittest.mock import patch

import storage_sync


class StorageSyncMissingObjectTests(unittest.TestCase):
    def test_supabase_404_is_missing(self):
        response = type("Response", (), {"status_code": 404})()
        self.assertTrue(storage_sync._is_missing_object_response(response))

    def test_supabase_400_object_not_found_is_missing(self):
        response = type(
            "Response",
            (),
            {
                "status_code": 400,
                "json": lambda self: {
                    "statusCode": "404",
                    "error": "Not Found",
                    "message": "Object not found",
                },
            },
        )()
        self.assertTrue(storage_sync._is_missing_object_response(response))

    def test_other_supabase_400_is_not_treated_as_missing(self):
        response = type(
            "Response",
            (),
            {
                "status_code": 400,
                "json": lambda self: {
                    "error": "InvalidJWT",
                    "message": "Invalid JWT",
                },
            },
        )()
        self.assertFalse(storage_sync._is_missing_object_response(response))

    @patch.dict(
        "os.environ",
        {
            "SUPABASE_URL": "https://example.supabase.co",
            "SUPABASE_SERVICE_ROLE_KEY": "test-key",
        },
    )
    @patch("storage_sync.requests.get")
    def test_missing_remote_manifest_means_fetch_instead_of_abort(self, mock_get):
        response = type(
            "Response",
            (),
            {
                "status_code": 400,
                "json": lambda self: {"statusCode": "404", "message": "Object not found"},
            },
        )()
        mock_get.return_value = response
        self.assertFalse(storage_sync.remote_month_complete("EURUSD", "2000-05"))
        mock_get.assert_called_once()


if __name__ == "__main__":
    unittest.main()
