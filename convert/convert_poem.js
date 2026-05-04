// convert-poem.js
const XLSX = require('xlsx');
const fs = require('fs');

// 检查文件是否存在
const excelFile = 'poem_questions.xlsx';
if (!fs.existsSync(excelFile)) {
    console.error(`❌ 找不到文件: ${excelFile}`);
    console.log('请确保 Excel 文件在当前目录下');
    process.exit(1);
}

console.log('📖 正在读取 Excel 文件...');

// 读取 Excel 文件
const workbook = XLSX.readFile(excelFile);
const sheet = workbook.Sheets[workbook.SheetNames[0]];
const data = XLSX.utils.sheet_to_json(sheet);

console.log(`📊 读取到 ${data.length} 条数据`);

// 处理数据
const processedData = data.map(row => {
    // 处理 poemLines 字段（诗句行，带填空标记）
    if (row.poemLines && typeof row.poemLines === 'string') {
        try {
            // 尝试解析 JSON 格式
            row.poemLines = JSON.parse(row.poemLines);
        } catch (e) {
            // 如果是用 | 分隔的多行，转换为数组
            row.poemLines = row.poemLines.split('|').map(s => s.trim());
        }
    }
    
    // 处理 answers 字段（正确答案数组）
    if (row.answers && typeof row.answers === 'string') {
        try {
            // 尝试解析 JSON 格式
            row.answers = JSON.parse(row.answers);
        } catch (e) {
            // 如果是用 | 分隔的多个答案，转换为数组
            row.answers = row.answers.split('|').map(s => s.trim());
        }
    }
    
    // 处理 questions 字段（兼容旧格式）
    if (row.question && typeof row.question === 'string') {
        row.question = row.question;
    }
    
    // 处理 answer 字段（兼容旧格式）
    if (row.answer && typeof row.answer === 'string') {
        if (!row.answers) {
            row.answers = [row.answer];
        }
    }
    
    // 确保 grade 是数字
    if (row.grade !== undefined) {
        row.grade = parseInt(row.grade);
    }
    
    // 确保 difficulty 是数字
    if (row.difficulty !== undefined) {
        row.difficulty = parseInt(row.difficulty);
    }
    
    return row;
});

// 输出 JSON Lines 格式（每行一个 JSON 对象）
const jsonLines = processedData.map(item => JSON.stringify(item)).join('\n');
fs.writeFileSync('poem_questions.json', jsonLines, 'utf8');

console.log(`✅ 转换完成！`);
console.log(`📁 输出文件: poem_questions.json`);
console.log(`📊 共 ${processedData.length} 条数据`);
