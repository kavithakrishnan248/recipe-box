# recipe-box
Store and browse collection of recipes

## How to run

You need the .NET 10 SDK and a SQL Server instance. From the repo root:

```powershell
dotnet tool restore
dotnet user-secrets set "ConnectionStrings:Default" "<your connection string>" --project api
dotnet ef database update --project api
dotnet run --project api --launch-profile http
```

The API listens on http://localhost:5080. To try it, open `api/recipes.http` in VS Code with the REST Client extension and click "Send Request".

## Web app

You need Node.js and npm. Start the API first (above, with the `http` profile), then:

```powershell
cd web
npm install
npm start
```

Open http://localhost:4200. Pages: the recipe list with search (`/`), a recipe's details with Edit and Delete (`/recipes/:id`), and the create and edit form (`/recipes/new`, `/recipes/:id/edit`). The dev build calls the API at http://localhost:5080/api (see `web/src/environments/environment.development.ts`), and the API's CORS settings allow that origin in Development.

Run the unit tests with `npm test`.
