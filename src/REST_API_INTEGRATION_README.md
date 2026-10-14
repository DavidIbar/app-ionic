# Ionic REST API integration template

## Added file
- `app/services/rest-api.service.ts`: reusable Angular service with GET, POST, PUT, PATCH and DELETE methods, loading state, error state, request timeout, and API status reporting.

The application uses the existing dynamic API host configuration and the PHP files in `database/`. Login/register, check-in creation and history use their existing endpoints. Check-in updates and deletes are backed by `update_checkin.php` and `delete_checkin.php`; copy these files with the other API files into the configured `ionic_api` directory.

## Usage examples
```ts
const result = await this.restApi.get<ApiResponse>('checkin_history.php', { user_id: userId });
const created = await this.restApi.post<ApiResponse>('save_checkin.php', payload);
const replaced = await this.restApi.put<ApiResponse>('update_checkin.php', payload);
const changed = await this.restApi.patch<ApiResponse>('update_checkin.php', { id, note: 'Updated note' });
await this.restApi.delete<ApiResponse>('delete_checkin.php', { params: { id: checkinId } });
```

PUT validates the complete editable representation. PATCH sends only the changed fields (plus the record id), and DELETE requires the authenticated user to own the record.

## Loading and errors
- Bind `restApi.isLoading()` to a spinner or disable a submit button while a request is running. The service tracks active requests, so one completion cannot clear loading while another request is still running.
- Display `restApi.lastError()` in the UI.
- The service also reports requests through the existing `ApiStatusService` component.
- Do not include passwords or session tokens in debug logs/screenshots.
