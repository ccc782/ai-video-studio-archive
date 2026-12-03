const fs=require('fs'),vm=require('vm');
const code=fs.readFileSync(process.argv[3]);
const s=new vm.Script(' '.repeat(626832),{cachedData:code,filename:'edigent'});
console.log('cachedDataRejected =',s.cachedDataRejected);
