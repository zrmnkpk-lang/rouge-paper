module.exports=async function useWorkbenchFixture(page,overrides={}){
  const {defaultBookVision}=await import('../src/core/book-vision.js');
  const values={...defaultBookVision,...overrides};
  await page.route('**/__workbench-config',route=>{
    const request=route.request();
    if(request.method()==='PATCH')Object.assign(values,request.postDataJSON());
    return route.fulfill({json:values});
  });
};
