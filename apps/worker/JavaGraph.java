import com.sun.source.tree.*;
import com.sun.source.util.*;
import java.io.*;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.*;
import javax.tools.*;

// Only parse in-memory compilation units. No symbol attribution, annotation
// processing, bytecode generation, project classpath or build configuration.
class JavaGraph {
    static class Input extends SimpleJavaFileObject {
        final String source;
        Input(int i, String source) {
            super(URI.create("mem:///Unit" + i + ".java"), Kind.SOURCE);
            this.source = source;
        }
        public CharSequence getCharContent(boolean ignoreErrors) { return source; }
    }

    static final String WEB = "org.springframework.web.bind.annotation.";
    static final String STEREO = "org.springframework.stereotype.";
    static final Set<String> VERBS = Set.of("GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS");
    static final Base64.Encoder encoder = Base64.getEncoder();
    static int count;
    static void emit(String tag, Object... values) {
        if (++count > 65000) throw new IllegalStateException("fact limit");
        StringBuilder row = new StringBuilder(tag);
        for (Object v : values) {
            String s = v.toString();
            if (s.length() > 512) throw new IllegalStateException("identifier limit");
            row.append('\t').append(encoder.encodeToString(s.getBytes(StandardCharsets.UTF_8)));
        }
        System.out.println(row);
    }

    final CompilationUnitTree unit;
    final SourcePositions positions;
    final Set<String> imports = new HashSet<>();
    JavaGraph(CompilationUnitTree unit, SourcePositions positions) {
        this.unit = unit;
        this.positions = positions;
    }
    int line(Tree t) {
        return (int) unit.getLineMap().getLineNumber(positions.getStartPosition(unit, t));
    }
    int declarationLine(MethodTree method) {
        var annotations = method.getModifiers().getAnnotations();
        if (annotations.isEmpty()) return line(method);
        // javac includes leading annotations in the declaration span. Point
        // at the signature and keep mapping annotations as separate evidence.
        long start = positions.getStartPosition(unit, method);
        if (start != positions.getStartPosition(unit, annotations.get(0))) return line(method);
        int end = (int) positions.getEndPosition(unit, annotations.get(annotations.size()-1));
        try {
            CharSequence text = unit.getSourceFile().getCharContent(true);
            if (end < 0) return line(method);
            while (end < text.length() && Character.isWhitespace(text.charAt(end))) end++;
            return (int) unit.getLineMap().getLineNumber(end);
        } catch (IOException e) {
            return line(method);
        }
    }
    String type(Tree t) {
        if (t instanceof ParameterizedTypeTree p) return type(p.getType());
        if (t instanceof IdentifierTree || t instanceof MemberSelectTree) return t.toString();
        return "";
    }
    boolean imported(String actual, String expected) {
        if (actual.equals(expected)) return true;
        int dot = expected.lastIndexOf('.');
        if (!actual.equals(expected.substring(dot + 1))) return false;
        for (String name : imports)
            if (name.endsWith("." + actual) && !name.equals(expected)) return false;
        return imports.contains(expected) || imports.contains(expected.substring(0, dot + 1) + "*");
    }
    boolean annotation(ModifiersTree mods, String qualified) {
        return mods.getAnnotations().stream().anyMatch(a -> imported(a.getAnnotationType().toString(), qualified));
    }
    String role(ClassTree c) {
        ModifiersTree m = c.getModifiers();
        if (annotation(m, WEB+"RestController") || annotation(m, STEREO+"Controller")) return "controller";
        if (annotation(m, STEREO+"Service")) return "service";
        if (annotation(m, STEREO+"Repository")) return "repository";
        for (Tree t : c.getImplementsClause())
            for (String base : List.of("repository.CrudRepository", "repository.Repository", "jpa.repository.JpaRepository"))
                if (imported(type(t), "org.springframework.data."+base)) return "repository";
        return "";
    }

    record Mapping(String verb, String path, int line) {}
    Mapping mapping(ModifiersTree mods) {
        Mapping found = null;
        for (AnnotationTree a : mods.getAnnotations()) {
            String name = a.getAnnotationType().toString();
            String verb = imported(name, WEB+"RequestMapping") ? "" : null;
            for (String v : List.of("Get","Post","Put","Patch","Delete"))
                if (imported(name, WEB+v+"Mapping")) verb = v.toUpperCase(Locale.ROOT);
            if (verb == null) continue;
            if (found != null) return null;
            String path = null;
            for (ExpressionTree arg : a.getArguments()) {
                String key = "value";
                if (arg instanceof AssignmentTree pair) {
                    key = pair.getVariable().toString();
                    arg = pair.getExpression();
                }
                if (key.equals("method")) {
                    if (!verb.isEmpty() || !(arg instanceof MemberSelectTree sel)
                        || !imported(sel.getExpression().toString(), WEB+"RequestMethod")) return null;
                    verb = sel.getIdentifier().toString();
                    if (!VERBS.contains(verb)) return null;
                } else if (key.equals("value") || key.equals("path")) {
                    if (path != null || !(arg instanceof LiteralTree l) || !(l.getValue() instanceof String s)) return null;
                    path = s;
                } else if (!key.equals("name")) return null;
            }
            found = new Mapping(verb, path == null ? "" : path, line(a));
        }
        return found;
    }

    void read(int index) {
        emit("file", index, unit.getPackageName() == null ? "" : unit.getPackageName());
        for (ImportTree i : unit.getImports()) {
            if (i.isStatic()) continue;
            String name = i.getQualifiedIdentifier().toString();
            imports.add(name);
            emit("import", name, line(i));
        }
        for (Tree t : unit.getTypeDecls()) {
            if (!(t instanceof ClassTree c)) continue;
            String role = role(c);
            emit("type", c.getSimpleName(), line(c), role, c.getKind()==Tree.Kind.INTERFACE);
            if (c.getExtendsClause() != null) emit("parent", type(c.getExtendsClause()));
            for (Tree parent : c.getImplementsClause()) emit("base", type(parent));
            Map<String,String> fields = new HashMap<>();
            for (Tree member : c.getMembers())
                if (member instanceof VariableTree v) fields.put(v.getName().toString(), type(v.getType()));
            Mapping prefix = mapping(c.getModifiers());
            boolean mapped = annotation(c.getModifiers(), WEB+"RequestMapping");
            for (Tree member : c.getMembers()) {
                if (!(member instanceof MethodTree m)) continue;
                String name = m.getName().toString();
                emit("method", name, declarationLine(m), m.getParameters().size(), m.getBody()!=null,
                    m.getModifiers().getFlags().contains(javax.lang.model.element.Modifier.STATIC),
                    m.getModifiers().getFlags().contains(javax.lang.model.element.Modifier.PUBLIC)
                    || m.getModifiers().getFlags().contains(javax.lang.model.element.Modifier.PROTECTED));
                if (role.equals("controller") && (!mapped || prefix != null)) {
                    Mapping route = mapping(m.getModifiers());
                    if (route != null && !route.verb.isEmpty()
                            && (prefix == null || prefix.verb.isEmpty() || prefix.verb.equals(route.verb)))
                        emit("route", route.verb, prefix==null ? "" : prefix.path, route.path, route.line);
                }
                if (m.getBody() == null) continue;
                Set<String> shadow = new HashSet<>();
                for (VariableTree p : m.getParameters()) shadow.add(p.getName().toString());
                new TreeScanner<Void,Void>() {
                    public Void visitVariable(VariableTree v, Void unused) {
                        shadow.add(v.getName().toString());
                        return super.visitVariable(v, unused);
                    }
                }.scan(m.getBody(), null);
                new TreeScanner<Void,Void>() {
                    public Void visitClass(ClassTree c, Void unused) { return null; }
                    public Void visitLambdaExpression(LambdaExpressionTree l, Void unused) {
                        emit("skip");
                        return null;
                    }
                    public Void visitMethodInvocation(MethodInvocationTree call, Void unused) {
                        String receiver = "", method = "";
                        ExpressionTree selector = call.getMethodSelect();
                        if (selector instanceof IdentifierTree id) {
                            receiver = "this";
                            method = id.getName().toString();
                        } else if (selector instanceof MemberSelectTree sel) {
                            method = sel.getIdentifier().toString();
                            ExpressionTree obj = sel.getExpression();
                            if (obj instanceof IdentifierTree simple) {
                                String k = simple.getName().toString();
                                if (k.equals("this")) receiver = "this";
                                else if (!shadow.contains(k)) receiver = fields.getOrDefault(k,"#"+k);
                            } else if (obj instanceof MemberSelectTree field && field.getExpression().toString().equals("this")) {
                                receiver = fields.getOrDefault(field.getIdentifier().toString(),"");
                            }
                        }
                        emit("call",receiver,method,call.getArguments().size(),line(call));
                        return super.visitMethodInvocation(call, unused);
                    }
                }.scan(m.getBody(), null);
            }
        }
    }

    public static void main(String[] args) throws Exception {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.US_ASCII));
        List<Input> files = new ArrayList<>();
        Map<URI,Integer> index = new HashMap<>();
        for (String s; (s=in.readLine())!=null;) {
            Input f = new Input(files.size(), new String(Base64.getDecoder().decode(s),StandardCharsets.UTF_8));
            index.put(f.toUri(), files.size());
            files.add(f);
        }
        var compiler = ToolProvider.getSystemJavaCompiler();
        Set<URI> invalid = new HashSet<>();
        DiagnosticListener<JavaFileObject> listener = d -> {
            if (d.getKind()==Diagnostic.Kind.ERROR && d.getSource()!=null) invalid.add(d.getSource().toUri());
        };
        try (var fm = compiler.getStandardFileManager(listener, Locale.ROOT, StandardCharsets.UTF_8)) {
            JavacTask task = (JavacTask)compiler.getTask(null, fm, listener, List.of("-proc:none","--release","17"), null, files);
            var parsed = task.parse();
            var positions = Trees.instance(task).getSourcePositions();
            for (var unit : parsed) {
                URI uri = unit.getSourceFile().toUri();
                if (invalid.contains(uri)) emit("invalid",index.get(uri));
                else new JavaGraph(unit,positions).read(index.get(uri));
            }
        }
    }
}
