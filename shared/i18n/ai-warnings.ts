/** Also used for saved AI notes and existing activity records. */
export const aiWarnings = {
  '已忽略模型附带的非判题字段，仅保留题号、判定、分值与评价；附加字段不会写入成绩或处理记录。':
    'Extra model fields were ignored. Only the question ID, verdict, points and feedback were kept. Other fields will not be saved in scores or activity logs.',
  '模型未提供部分优点或改进列表，已按空列表显示；判定与分值未更改。':
    'Some lists of strengths or improvements were missing and are shown as empty. The verdict and points are unchanged.',
  '题目含图但未发送给模型，需人工核对；此类结果不能自动通过审核。':
    'An image was not sent to the model. Check it manually. This result cannot be approved automatically.',
  '资料含远程、缺失或不支持的图片，未发送，需人工核对。':
    'Remote, missing or unsupported images were omitted. Review them manually.',
  '图片超过单次 8 张或约 6 MiB 的限制，部分图片未发送，需分批人工核对。':
    'Some images exceeded the limit of 8 images or about 6 MiB per request. Check them manually in batches.',
  '本次依据题集保存的v{0}内容分析，原题可能已修改。':
    'Based on version {0} saved in this set. The original may have changed.',
  '本次依据题集保存的v{0}内容评价，未修改历史成绩。':
    'Assessed using version {0} in this set. Previous grades are unchanged.',
  '模型未返回明确的无分判定；相关结果仅可复查或写入笔记，请重新判题后应用。':
    'The model gave no clear unscored verdict. You may review or save the result as a note. Request another assessment to apply it.',
};
