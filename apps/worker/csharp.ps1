# Parse only. Never load assemblies or evaluate code from the repository.
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.Encoding]::UTF8
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
function SourceLine($node) { $node.GetLocation().GetLineSpan().StartLinePosition.Line + 1 }
function RouteAttribute($node, $pattern) {
    $matchesFound = @()
    foreach ($list in $node.AttributeLists) {
        foreach ($attr in $list.Attributes) {
            $key = $attr.Name.ToString() -creplace '^Microsoft\.AspNetCore\.Mvc\.', '' -creplace 'Attribute$', ''
            if ($key -cnotmatch $pattern) { continue }
            $value = ''
            if ($attr.ArgumentList.Arguments.Count -gt 0) {
                $arg = $attr.ArgumentList.Arguments[0]
                if ($attr.ArgumentList.Arguments.Count -ne 1 -or $arg.NameEquals -or $arg.NameColon -or $arg.Expression.Kind().ToString() -ne 'StringLiteralExpression') {return @{invalid=$true}}
                $value = $arg.Expression.Token.ValueText
            }
            $matchesFound += @{name=$key; path=$value; line=(SourceLine $attr)}
        }
    }
    if ($matchesFound.Count -gt 1) {return @{invalid=$true}}
    if ($matchesFound.Count -eq 1) { return $matchesFound[0] }
}
function ParseSource([string]$source) {
    $tree = [Microsoft.CodeAnalysis.CSharp.CSharpSyntaxTree]::ParseText($source)
    $root = $tree.GetRoot()
    if ($root.ContainsDiagnostics -and @($tree.GetDiagnostics() | Where-Object Severity -eq Error).Count) {return $null}
    $unit = @{scope=''; imports=[Collections.Generic.List[object]]::new(); methods=[Collections.Generic.List[object]]::new(); types=[Collections.Generic.List[object]]::new(); routes=[Collections.Generic.List[object]]::new(); skipped=0}
    $all = @($root.DescendantNodes())
    $mvc = $false
    foreach ($node in $all) {
        if ($node.GetType().Name -eq 'UsingDirectiveSyntax' -and $node.Name) {
            $spec = $node.Name.ToString()
            $unit.imports.Add(@{specifier=$spec;line=(SourceLine $node)})
            if ($spec -ceq 'Microsoft.AspNetCore.Mvc' -and !$node.Alias) {$mvc=$true}
        }
    }
    foreach ($class in $all) {
        if ($class.GetType().Name -ne 'ClassDeclarationSyntax') {continue}
        $ns = @($class.Ancestors() | Where-Object {$_.GetType().Name -like '*NamespaceDeclarationSyntax'} | ForEach-Object {$_.Name.ToString()})
        [array]::Reverse($ns)
        $scope = $ns -join '.'
        if ($class.Parent.GetType().Name -eq 'ClassDeclarationSyntax') {$unit.skipped++;continue}
        $owner = $class.Identifier.ValueText
        $controller = $mvc -and ($owner -cmatch 'Controller$' -or (RouteAttribute $class '^ApiController$'))
        $role = if ($controller) {'controller'} elseif ($owner -cmatch 'Service$') {'service'} elseif ($owner -cmatch 'Repository$') {'repository'} else {''}
        $unit.types.Add(@{name=$owner;line=(SourceLine $class.Identifier);role=$role})
        $prefix = RouteAttribute $class '^Route$'
        $fields = [Collections.Generic.Dictionary[string,string]]::new()
        foreach ($field in $class.Members) {
            if ($field.GetType().Name -eq 'FieldDeclarationSyntax') {
                foreach ($variable in $field.Declaration.Variables) {$fields[$variable.Identifier.ValueText]=$field.Declaration.Type.ToString()}
            }
        }
        foreach ($m in $class.Members) {
            if ($m.GetType().Name -ne 'MethodDeclarationSyntax' -or (!$m.Body -and !$m.ExpressionBody)) {continue}
            $name = $m.Identifier.ValueText
            $method = @{scope=$scope;name=$name;owner=$owner;role=$role;line=(SourceLine $m.Identifier);arity=$m.ParameterList.Parameters.Count;calls=[Collections.Generic.List[object]]::new()}
            $unit.methods.Add($method)
            $route = RouteAttribute $m '^Http(Get|Post|Put|Patch|Delete|Head|Options)$'
            if ($controller -and $route) {
                if ($route.invalid -or $prefix.invalid -or $m.Modifiers.Text -cnotcontains 'public' -or $m.Modifiers.Text -ccontains 'static' -or (RouteAttribute $m '^(NonAction|Route)$')) {$unit.skipped++}
                else {
                    $url = $route.path
                    if (!$url.StartsWith('/') -and !$url.StartsWith('~/')) { $url = ([string]$prefix.path).Trim('/') + '/' + $url }
                    $url = '/' + $url.TrimStart('~').Trim('/')
                    $url = $url.Replace('[controller]',($owner -creplace 'Controller$','')).Replace('[action]',$name)
                    $unit.routes.Add(@{scope=$scope;verb=$route.name.Substring(4).ToUpperInvariant();path=$url;line=$route.line;name=$name;owner=$owner;arity=$method.arity})
                }
            }
            $shadow = [Collections.Generic.HashSet[string]]::new()
            foreach ($p in $m.ParameterList.Parameters) {[void]$shadow.Add($p.Identifier.ValueText)}
            $nodes = @($m.DescendantNodes())
            foreach ($n in $nodes) {
                if ($n.GetType().Name -in 'VariableDeclaratorSyntax','LocalFunctionStatementSyntax','SingleVariableDesignationSyntax') {[void]$shadow.Add($n.Identifier.ValueText)}
            }
            foreach ($call in $nodes) {
                if ($call.GetType().Name -ne 'InvocationExpressionSyntax') {continue}
                $target=$owner
                $unknown=$false
                $expr=$call.Expression
                if ($expr.GetType().Name -eq 'IdentifierNameSyntax') {
                    $key=$expr.Identifier.ValueText
                    $unknown=$shadow.Contains($key)
                } elseif ($expr.GetType().Name -eq 'MemberAccessExpressionSyntax') {
                    $key=$expr.Name.Identifier.ValueText
                    $receiver=$expr.Expression.ToString()
                    if ($receiver -cne 'this') {
                        $field=$receiver -creplace '^this\.', ''
                        if ($fields.ContainsKey($field) -and ($field -cne $receiver -or !$shadow.Contains($field))) {$target=$fields[$field]}
                        else {$unknown=$true}
                    }
                } else {$unit.skipped++;continue}
                foreach ($parent in $call.Ancestors()) {
                    if ($parent -eq $m) {break}
                    if ($parent.GetType().Name -match 'Lambda|LocalFunction|AnonymousMethod|Attribute') {$unknown=$true;break}
                }
                $method.calls.Add(@{owner=$target;name=$key;line=(SourceLine $call);arity=$call.ArgumentList.Arguments.Count;unknown=$unknown})
            }
        }
    }
    return $unit
}
$results=[Collections.Generic.List[object]]::new()
foreach ($item in (ConvertFrom-Json -InputObject ([Console]::In.ReadToEnd()))) {
    $results.Add((ParseSource $item.text))
}
[Console]::Write((ConvertTo-Json -InputObject $results -Depth 10 -Compress))
