using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace SupportDashboard.Api.Infrastructure;

/// <summary>
/// Binds enums from the query string by name only. The framework's binder also accepts numbers and the flags
/// syntax "A,B", which it ORs together, so <c>status=Resolved,InProgress</c> silently became Closed.
/// </summary>
public sealed class StrictEnumModelBinderProvider : IModelBinderProvider
{
    public IModelBinder? GetBinder(ModelBinderProviderContext context) =>
        context.Metadata.IsEnum && context.BindingInfo.BindingSource != BindingSource.Body
            ? new StrictEnumModelBinder(context.Metadata.UnderlyingOrModelType, context.Metadata.IsReferenceOrNullableType)
            : null;
}

public sealed class StrictEnumModelBinder(Type enumType, bool nullable) : IModelBinder
{
    public Task BindModelAsync(ModelBindingContext bindingContext)
    {
        var result = bindingContext.ValueProvider.GetValue(bindingContext.ModelName);
        if (result == ValueProviderResult.None)
        {
            return Task.CompletedTask;
        }

        bindingContext.ModelState.SetModelValue(bindingContext.ModelName, result);
        var value = result.FirstValue?.Trim() ?? string.Empty;

        if (value.Length == 0 && nullable)
        {
            bindingContext.Result = ModelBindingResult.Success(null);
        }
        else if (value.Length > 0 && value.All(char.IsAsciiLetter) && Enum.TryParse(enumType, value, ignoreCase: true, out var parsed))
        {
            bindingContext.Result = ModelBindingResult.Success(parsed);
        }
        else
        {
            bindingContext.ModelState.TryAddModelError(bindingContext.ModelName,
                $"'{value}' is not a valid {bindingContext.ModelName}. Use one of: {string.Join(", ", Enum.GetNames(enumType))}.");
        }

        return Task.CompletedTask;
    }
}
