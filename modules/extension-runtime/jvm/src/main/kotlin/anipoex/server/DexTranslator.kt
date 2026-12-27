package anipoex.server

import com.googlecode.d2j.DexConstants
import com.googlecode.d2j.DexLabel
import com.googlecode.d2j.Method
import com.googlecode.d2j.dex.Dex2jar
import com.googlecode.d2j.node.DexClassNode
import com.googlecode.d2j.node.DexCodeNode
import com.googlecode.d2j.node.DexFileNode
import com.googlecode.d2j.node.DexMethodNode
import com.googlecode.d2j.node.insn.BaseSwitchStmtNode
import com.googlecode.d2j.node.insn.DexLabelStmtNode
import com.googlecode.d2j.node.insn.JumpStmtNode
import com.googlecode.d2j.node.insn.MethodStmtNode
import com.googlecode.d2j.node.insn.Stmt2RNode
import com.googlecode.d2j.node.insn.TypeStmtNode
import com.googlecode.d2j.reader.BaseDexFileReader
import com.googlecode.d2j.reader.DexFileReader
import com.googlecode.d2j.reader.MultiDexFileReader
import com.googlecode.d2j.reader.Op
import com.googlecode.d2j.visitors.DexFileVisitor
import org.objectweb.asm.ClassReader
import org.objectweb.asm.ClassVisitor
import org.objectweb.asm.ClassWriter
import org.objectweb.asm.MethodVisitor
import org.objectweb.asm.Opcodes
import org.objectweb.asm.commons.ClassRemapper
import org.objectweb.asm.commons.SimpleRemapper
import java.io.File
import java.nio.file.Files
import java.nio.file.Path
import java.util.zip.ZipEntry
import java.util.zip.ZipFile
import java.util.zip.ZipOutputStream

/**
 * Translates every dex in the APK into one JVM jar, with the options
 * Suwayomi's PackageTools uses.
 * @see https://github.com/Suwayomi/Suwayomi-Server/blob/master/server/src/main/kotlin/suwayomi/tachidesk/manga/impl/util/PackageTools.kt
 */
fun dexToJar(apk: File, jar: File) {
    // dex2jar writes a jar through jdk.zipfs, which the java.base-only
    // runtime lacks; given a directory, it writes that instead.
    val classes = Files.createTempDirectory(jar.parentFile.toPath(), "classes")
    try {
        val isInterface = translate(apk, classes)
        ZipOutputStream(jar.outputStream().buffered()).use { zip ->
            Files.walk(classes).use { paths ->
                paths.filter { Files.isRegularFile(it) }.forEach { path ->
                    zip.putNextEntry(ZipEntry(classes.relativize(path).joinToString("/")))
                    zip.write(repairClass(Files.readAllBytes(path), isInterface))
                    zip.closeEntry()
                }
            }
            // Android's class loader reads resources (assets/, translations) from
            // the APK; its signature files would make the jar look signed.
            ZipFile(apk).use { source ->
                source.entries().asSequence()
                    .filter { !it.isDirectory && !it.name.endsWith(".dex") && !it.name.startsWith("META-INF/") }
                    .forEach { entry ->
                        zip.putNextEntry(ZipEntry(entry.name))
                        source.getInputStream(entry).use { it.copyTo(zip) }
                        zip.closeEntry()
                    }
            }
        }
    } finally {
        classes.toFile().deleteRecursively()
    }
}

// Returns whether a class (internal name) is an interface: the dex's own
// classes, then the runtime's and the JDK's.
private fun translate(apk: File, classes: Path): (String) -> Boolean {
    val reader = MultiDexFileReader.open(apk.readBytes())
    val dex = DexFileNode()
    reader.accept(dex, DexFileReader.SKIP_DEBUG)
    fixInlinedConstructors(dex)
    translate(dex, reader.dexVersion, classes)
    val known = dex.clzs.associate { it.className.removePrefix("L").removeSuffix(";") to (it.access and DexConstants.ACC_INTERFACE != 0) }
    val elsewhere = HashMap<String, Boolean>()
    return { name ->
        known[name] ?: elsewhere.getOrPut(name) {
            ClassLoader.getSystemResourceAsStream("$name.class")?.use { ClassReader(it).access and Opcodes.ACC_INTERFACE != 0 } ?: false
        }
    }
}

internal fun translate(dex: DexFileNode, version: Int, classes: Path) {
    Dex2jar.from(NodeReader(dex, version))
        .reUseReg(false)
        .topoLogicalSort()
        .skipDebug(true)
        .optimizeSynchronized(false)
        .printIR(false)
        .noCode(false)
        .skipExceptions(false)
        .dontSanitizeNames(true)
        .computeFrames(true)
        .to(classes)
}

// R8 inlines trivial constructors into `Y.<init>` calls on an X (Y above X's
// direct super) that ART runs and the JVM verifier rejects.
internal fun fixInlinedConstructors(dex: DexFileNode) {
    val classes = dex.clzs.associateBy { it.className }
    // Added after the walk: the class being fixed is often the one whose
    // code is walked.
    val added = mutableMapOf<Method, Pair<DexClassNode, DexMethodNode>>()

    // A constructor on `owner` with superConstructor's parameters that ends
    // in superConstructor; null when a class in between isn't in the dex.
    fun constructorOn(owner: String, superConstructor: Method): Method? {
        if (owner == superConstructor.owner) return superConstructor
        val cls = classes[owner] ?: return null
        val constructor = Method(owner, "<init>", superConstructor.parameterTypes, "V")
        if (cls.methods.orEmpty().any { it.method == constructor } || constructor in added) return constructor
        val next = constructorOn(cls.superClass ?: return null, superConstructor) ?: return null
        added[constructor] = cls to delegatingConstructor(constructor, next)
        return constructor
    }

    dex.clzs.forEach { cls ->
        cls.methods.orEmpty().forEach { method ->
            val code = method.codeNode ?: return@forEach
            // In a constructor, `this` is the first of the incoming registers,
            // which sit at the end.
            val entry = if (method.method.name == "<init>") mapOf(code.totalRegister - registersOf(method.method) to THIS) else emptyMap()
            // Each register's object that has no <init> yet, and what they
            // were at the jumps to each label.
            var created = entry.toMutableMap()
            val atLabel = mutableMapOf<DexLabel, Map<Int, String>>()
            code.stmts.forEachIndexed { index, stmt ->
                when (stmt) {
                    is DexLabelStmtNode -> atLabel[stmt.label]?.let { created += it }
                    is JumpStmtNode -> atLabel.putIfAbsent(stmt.label, created.toMap())
                    is BaseSwitchStmtNode -> stmt.labels.forEach { atLabel.putIfAbsent(it, created.toMap()) }
                    is TypeStmtNode -> if (stmt.op == Op.NEW_INSTANCE) created[stmt.a] = stmt.type
                    is Stmt2RNode -> if (stmt.op in OBJECT_MOVES) {
                        val moved = created[stmt.b]
                        if (moved == null) created.remove(stmt.a) else created[stmt.a] = moved
                    }
                }
                if (stmt.op?.canContinue() == false) created = entry.toMutableMap()
                if (stmt !is MethodStmtNode || stmt.method.name != "<init>" || stmt.args.isEmpty()) return@forEachIndexed
                val receiver = stmt.args[0]
                val createdType = created.remove(receiver) ?: return@forEachIndexed
                val owner = if (createdType == THIS) cls.superClass else createdType
                if (owner == null || owner == stmt.method.owner) return@forEachIndexed
                // A constructor's `this(...)` stays; a subclass built inside
                // its parent with the parent's constructor doesn't.
                if (createdType == THIS && stmt.method.owner == cls.className) return@forEachIndexed
                val target = constructorOn(owner, stmt.method) ?: return@forEachIndexed
                code.stmts[index] = MethodStmtNode(stmt.op, stmt.args, target)
            }
        }
    }
    added.values.forEach { (target, constructor) ->
        (target.methods ?: mutableListOf<DexMethodNode>().also { target.methods = it }) += constructor
    }
}

// dex2jar 2.4.38 writes "java/util/Object" for classes it can't load, and an
// interface's methods with code as a class's: the JVM refuses both.
internal fun repairClass(classFile: ByteArray, isInterface: (String) -> Boolean = { false }): ByteArray {
    fun onInterface(opcode: Int, owner: String, name: String) =
        (opcode == Opcodes.INVOKESTATIC || opcode == Opcodes.INVOKESPECIAL) && name != "<init>" && isInterface(owner)
    // Such a call or method needs class file version 52; dex2jar writes 50,
    // kept elsewhere for its fallback verifier.
    var repairs = false
    val reader = ClassReader(classFile)
    val declaresInterface = reader.access and Opcodes.ACC_INTERFACE != 0
    reader.accept(
        object : ClassVisitor(Opcodes.ASM9) {
            override fun visitMethod(access: Int, name: String?, descriptor: String?, signature: String?, exceptions: Array<out String>?): MethodVisitor {
                if (declaresInterface && access and Opcodes.ACC_ABSTRACT == 0 && name != "<clinit>") repairs = true
                return object : MethodVisitor(Opcodes.ASM9) {
                    override fun visitMethodInsn(opcode: Int, owner: String, name: String, descriptor: String, isInterfaceCall: Boolean) {
                        if (!isInterfaceCall && onInterface(opcode, owner, name)) repairs = true
                    }
                }
            }
        },
        ClassReader.SKIP_DEBUG or ClassReader.SKIP_FRAMES,
    )
    // No ClassReader for the writer: copying its constant pool would keep the
    // "java/util/Object" entry.
    val writer = ClassWriter(0)
    val calls = object : ClassVisitor(Opcodes.ASM9, writer) {
        override fun visit(version: Int, access: Int, name: String?, signature: String?, superName: String?, interfaces: Array<out String>?) =
            super.visit(if (repairs) maxOf(version, Opcodes.V1_8) else version, access, name, signature, superName, interfaces)

        override fun visitMethod(access: Int, name: String?, descriptor: String?, signature: String?, exceptions: Array<out String>?): MethodVisitor =
            object : MethodVisitor(Opcodes.ASM9, super.visitMethod(access, name, descriptor, signature, exceptions)) {
                override fun visitMethodInsn(opcode: Int, owner: String, name: String, descriptor: String, isInterfaceCall: Boolean) =
                    super.visitMethodInsn(opcode, owner, name, descriptor, isInterfaceCall || onInterface(opcode, owner, name))
            }
    }
    reader.accept(ClassRemapper(calls, SimpleRemapper("java/util/Object", "java/lang/Object")), 0)
    return writer.toByteArray()
}

// No type descriptor reads so.
private const val THIS = "this"

private val OBJECT_MOVES = setOf(Op.MOVE_OBJECT, Op.MOVE_OBJECT_FROM16, Op.MOVE_OBJECT_16)

// Registers the arguments take, `this` included: long and double take two.
private fun registersOf(method: Method) = 1 + method.parameterTypes.sumOf { if (it == "J" || it == "D") 2 else 1 }

private fun delegatingConstructor(constructor: Method, superConstructor: Method) =
    DexMethodNode(DexConstants.ACC_PUBLIC or DexConstants.ACC_CONSTRUCTOR, constructor).apply {
        // Only the arguments: `this` is register 0, the parameters follow.
        val registers = registersOf(constructor)
        codeNode = DexCodeNode().apply {
            visitRegister(registers)
            visitMethodStmt(Op.INVOKE_DIRECT_RANGE, IntArray(registers) { it }, superConstructor)
            visitStmt0R(Op.RETURN_VOID)
        }
    }

/** Hands dex2jar the repaired tree instead of the APK's bytes. */
private class NodeReader(private val dex: DexFileNode, private val version: Int) : BaseDexFileReader {
    override fun getDexVersion() = version
    override fun getClassNames(): List<String> = dex.clzs.map { it.className }
    override fun accept(visitor: DexFileVisitor) = dex.accept(visitor)
    override fun accept(visitor: DexFileVisitor, config: Int) = dex.accept(visitor)
    override fun accept(visitor: DexFileVisitor, classIndex: Int, config: Int) = dex.clzs[classIndex].accept(visitor)
}
