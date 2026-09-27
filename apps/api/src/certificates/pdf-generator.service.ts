import { Injectable, Logger } from '@nestjs/common';
import PDFDocument from 'pdfkit';

export interface CertificatePdfOptions {
  recipientName: string;
  eventTitle: string;
  certificateType: string;
  certificateNumber: string;
  issueDate: Date;
  verificationUrl?: string;
  templateData?: Record<string, any>;
}

@Injectable()
export class PdfGeneratorService {
  private readonly logger = new Logger(PdfGeneratorService.name);

  /**
   * Generates a landscape A4 vector PDF certificate as a Node.js Buffer using pdfkit.
   */
  async generateCertificatePdf(options: CertificatePdfOptions): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      try {
        const doc = new PDFDocument({
          size: 'A4',
          layout: 'landscape',
          margin: 40
        });

        const chunks: Buffer[] = [];
        doc.on('data', (chunk: Buffer) => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', (err: Error) => reject(err));

        const width = doc.page.width;
        const height = doc.page.height;

        // Custom template styling or fallback theme
        const primaryColor = options.templateData?.primaryColor || '#1a73e8'; // Google Blue
        const secondaryColor = options.templateData?.secondaryColor || '#202124'; // Dark Slate
        const accentColor = options.templateData?.accentColor || '#ea4335'; // Red accent

        // Decorative Outer Border
        doc
          .rect(20, 20, width - 40, height - 40)
          .lineWidth(3)
          .stroke(primaryColor);

        doc
          .rect(26, 26, width - 52, height - 52)
          .lineWidth(1)
          .stroke(secondaryColor);

        // Header Title
        doc
          .fillColor(primaryColor)
          .fontSize(28)
          .font('Helvetica-Bold')
          .text('GDG ON CAMPUS', 0, 70, { align: 'center' });

        doc
          .fillColor(secondaryColor)
          .fontSize(14)
          .font('Helvetica')
          .text('ADITYA UNIVERSITY', 0, 105, { align: 'center' });

        // Certificate Category Banner
        const formattedType = options.certificateType.replace(/_/g, ' ');
        doc
          .fillColor(accentColor)
          .fontSize(22)
          .font('Helvetica-Bold')
          .text(`CERTIFICATE OF ${formattedType}`, 0, 150, { align: 'center' });

        // Presenter Text
        doc
          .fillColor('#5f6368')
          .fontSize(13)
          .font('Helvetica')
          .text('THIS IS PROUDLY PRESENTED TO', 0, 195, { align: 'center' });

        // Recipient Name
        doc
          .fillColor(secondaryColor)
          .fontSize(32)
          .font('Helvetica-Bold')
          .text(options.recipientName.toUpperCase(), 0, 225, { align: 'center' });

        // Event Context
        doc
          .fillColor('#5f6368')
          .fontSize(13)
          .font('Helvetica')
          .text(`for outstanding participation in`, 0, 275, { align: 'center' });

        doc
          .fillColor(primaryColor)
          .fontSize(20)
          .font('Helvetica-Bold')
          .text(options.eventTitle, 0, 300, { align: 'center' });

        // Date and Certificate ID Footer
        const dateStr = options.issueDate
          ? options.issueDate.toLocaleDateString('en-US', {
              year: 'numeric',
              month: 'long',
              day: 'numeric'
            })
          : new Date().toLocaleDateString();

        // Left Footer - Issue Date
        doc
          .fillColor(secondaryColor)
          .fontSize(10)
          .font('Helvetica-Bold')
          .text('ISSUE DATE', 60, 440);

        doc.fillColor('#5f6368').fontSize(10).font('Helvetica').text(dateStr, 60, 455);

        // Right Footer - Certificate Number
        doc
          .fillColor(secondaryColor)
          .fontSize(10)
          .font('Helvetica-Bold')
          .text('CERTIFICATE NO.', width - 260, 440, { align: 'right' });

        doc
          .fillColor('#5f6368')
          .fontSize(10)
          .font('Helvetica')
          .text(options.certificateNumber, width - 260, 455, { align: 'right' });

        // Center Signature Line
        doc
          .moveTo(width / 2 - 80, 445)
          .lineTo(width / 2 + 80, 445)
          .lineWidth(1)
          .stroke('#dadce0');

        doc
          .fillColor(secondaryColor)
          .fontSize(10)
          .font('Helvetica-Bold')
          .text('AUTHORIZED SIGNATURE', 0, 455, { align: 'center' });

        doc.end();
      } catch (err) {
        this.logger.error('Failed to generate PDF buffer', err);
        reject(err);
      }
    });
  }
}
